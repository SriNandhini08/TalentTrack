export function getRiasecV2QuestionIdentity(questionNumber: number) {
  if (!Number.isInteger(questionNumber) || questionNumber < 1 || questionNumber > 30) {
    throw new RangeError(`Unknown RIASEC question number: ${questionNumber}.`);
  }

  const questionId = `RIA${String(questionNumber).padStart(3, '0')}`;
  return {
    questionId,
    optionIds: [0, 1, 2, 3].map(optionIndex => `${questionId}_${String.fromCharCode(65 + optionIndex)}`),
  };
}

export const getRiasecV1QuestionIdentity = getRiasecV2QuestionIdentity;
