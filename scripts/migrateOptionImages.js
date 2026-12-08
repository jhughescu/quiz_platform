
// Migrates string-based question options to option objects.
// Usage: npm run migrate-option-images
require('dotenv').config();
const mongoose = require('mongoose');
const { mongoUri } = require('../src/config');

async function migrate() {
  if (!mongoUri) {
    throw new Error('MONGODB_URI is not set. Add it to your .env file.');
  }

  await mongoose.connect(mongoUri);

  const db = mongoose.connection.db;
  const questions = db.collection('questions');
  const deployments = db.collection('deployments');

  // Migrate options in standalone questions.
  const questionResult = await questions.updateMany(
    { options: { $type: 'array' } },
    [
      {
        $set: {
          options: {
            $map: {
              input: '$options',
              as: 'option',
              in: {
                $cond: [
                  { $eq: [{ $type: '$$option' }, 'string'] },
                  {
                    text: '$$option',
                    image: null
                  },
                  {
                    $mergeObjects: [
                      { image: null },
                      '$$option'
                    ]
                  }
                ]
              }
            }
          }
        }
      }
    ]
  );

  // Migrate options embedded in deployment snapshots.
  const deploymentResult = await deployments.updateMany(
    { questions: { $type: 'array' } },
    [
      {
        $set: {
          questions: {
            $map: {
              input: '$questions',
              as: 'question',
              in: {
                $mergeObjects: [
                  '$$question',
                  {
                    options: {
                      $cond: [
                        { $isArray: '$$question.options' },
                        {
                          $map: {
                            input: '$$question.options',
                            as: 'option',
                            in: {
                              $mergeObjects: [
                                { image: null },
                                '$$option'
                              ]
                            }
                          }
                        },
                        '$$question.options'
                      ]
                    }
                  }
                ]
              }
            }
          }
        }
      }
    ]
  );

  console.log('Option image migration completed.');
  console.log(`Questions matched: ${questionResult.matchedCount}`);
  console.log(`Questions modified: ${questionResult.modifiedCount}`);
  console.log(`Deployments matched: ${deploymentResult.matchedCount}`);
  console.log(`Deployments modified: ${deploymentResult.modifiedCount}`);
}

migrate()
  .catch((err) => {
    console.error('Option image migration failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
