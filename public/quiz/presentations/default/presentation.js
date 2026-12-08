import { renderTemplate } from "../../../js/template.js";
export async function renderPresentation(
  questions,
  renderQuestion,
  submitQuestion,
  resetQuiz,
) {
  const questionsContainer = document.getElementById("questions");
  for (let index = 0; index < questions.length; index++) {
    const html = await renderQuestion(questions[index], index);
    questionsContainer.insertAdjacentHTML("beforeend", html);
  }
  const submitHtml = await renderTemplate("/quiz/templates/quiz-submit.hbs");
  questionsContainer.insertAdjacentHTML("beforeend", submitHtml);
  questionsContainer
    .querySelector(".quiz-reset")
    .addEventListener("click", resetQuiz);
}
