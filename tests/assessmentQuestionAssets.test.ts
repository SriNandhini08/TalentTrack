import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { getQuestionImageById, QUESTION_IMAGE_BY_ID } from '../src/lib/questionImageById';

const MODULE_PREFIXES = ['RIA', 'APT', 'PER', 'ADA', 'SOF'];

test('all 150 assessment question IDs resolve to existing image assets', () => {
  assert.equal(Object.keys(QUESTION_IMAGE_BY_ID).length, 150);

  for (const prefix of MODULE_PREFIXES) {
    for (let questionNumber = 1; questionNumber <= 30; questionNumber += 1) {
      const questionId = `${prefix}${String(questionNumber).padStart(3, '0')}`;
      const image = getQuestionImageById(questionId);

      assert.ok(image, `Expected an image for ${questionId}`);
      assert.equal(image.isDiagram, prefix === 'APT');
      assert.ok(
        existsSync(new URL(`../public${image.src}`, import.meta.url)),
        `Expected the image file for ${questionId} to exist`,
      );
    }
  }
});

test('unknown assessment question IDs have no image fallback', () => {
  assert.equal(getQuestionImageById('UNKNOWN001'), null);
});
