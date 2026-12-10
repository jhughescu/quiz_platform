import { renderTemplate } from "../../../js/template.js";
export async function renderPresentation(
  questions,
  renderQuestion,
  submitQuestion,
  resetQuiz,
  savedAnswers = {},
) {
  const questionsContainer = document.getElementById("questions");
  for (let index = 0; index < questions.length; index++) {
    const question = questions[index];
    const submitted = Object.prototype.hasOwnProperty.call(
      savedAnswers,
      question.id,
    );
    const html = await renderQuestion(
      {
        ...question,
        submitted,
        savedAnswer: savedAnswers[question.id],
      },
      index,
    );
    questionsContainer.insertAdjacentHTML("beforeend", html);
  }
  const submitHtml = await renderTemplate("/quiz/templates/quiz-submit.hbs");
  questionsContainer.insertAdjacentHTML("beforeend", submitHtml);
  questionsContainer
    .querySelector(".quiz-reset")
    .addEventListener("click", resetQuiz);
}
