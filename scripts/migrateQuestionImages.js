
// Migrates single-image question references to images arrays.
// Usage: npm run migrate-question-images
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

  // Migrate standalone questions.
  const questionResult = await questions.updateMany(
    {},
    [
      {
        $set: {
          images: {
            $cond: [
              { $isArray: '$images' },
              '$images',
              {
                $cond: [
                  { $ne: [{ $ifNull: ['$image', null] }, null] },
                  ['$image'],
                  []
                ]
              }
            ]
          }
        }
      },
      { $unset: 'image' }
    ]
  );

  // Migrate questions embedded in deployments.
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
                  {
                    $arrayToObject: {
                      $filter: {
                        input: { $objectToArray: '$$question' },
                        as: 'field',
                        cond: { $ne: ['$$field.k', 'image'] }
                      }
                    }
                  },
                  {
                    images: {
                      $cond: [
                        { $isArray: '$$question.images' },
                        '$$question.images',
                        {
                          $cond: [
                            { $ne: [{ $ifNull: ['$$question.image', null] }, null] },
                            ['$$question.image'],
                            []
                          ]
                        }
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

  console.log('Image migration completed.');
  console.log(`Questions matched: ${questionResult.matchedCount}`);
  console.log(`Questions modified: ${questionResult.modifiedCount}`);
  console.log(`Deployments matched: ${deploymentResult.matchedCount}`);
  console.log(`Deployments modified: ${deploymentResult.modifiedCount}`);
}

migrate()
  .catch((err) => {
    console.error('Image migration failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
