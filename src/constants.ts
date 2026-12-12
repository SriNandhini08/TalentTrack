import { Question, TestId } from "./types";

export const JOURNEY: Record<TestId, { chapter: string; stage: string; line: string; beats: [string, string, string] }> = {
  interest: {
    chapter: "1",
    stage: "Forest of Paths",
    line: "The guide asks which kinds of work you would choose again.",
    beats: [
      "The first paths are still wide. Notice what you would rather spend a day doing.",
      "Some tracks fade. Stay with the work that still pulls you.",
      "The last markers before the forest opens onto the workshop.",
    ],
  },
  skills: {
    chapter: "2",
    stage: "Workshop of Wonders",
    line: "Patterns, mechanisms, and figures. Reason from what is given.",
    beats: [
      "The benches hold statements, words, and figures.",
      "Sequences and mechanisms. Use what the diagram shows.",
      "The last puzzles before the hall.",
    ],
  },
  personality: {
    chapter: "3",
    stage: "Personality",
    line: "See how you naturally plan your work, focus on details, work with people, and handle daily challenges.",
    beats: [
      "Read each short statement and rate how much it sounds like you.",
      "Use the same 5-point scale for every statement.",
      "Answer from 5 (Very much like me) down to 1 (Not like me at all).",
    ],
  },
  adaptability: {
    chapter: "4",
    stage: "Shifting Mountains",
    line: "The route changes. Show how you move when the plan does.",
    beats: [
      "New ground: tools, tasks, and sudden obstacles.",
      "The weather turns. Priorities and people shift with it.",
      "The far ridge: uncertainty, setbacks, and what you learn.",
    ],
  },
  "soft-skills": {
    chapter: "5",
    stage: "Council of Stars",
    line: "People are the terrain. How you speak and decide is the measure.",
    beats: [
      "The circle: listening, clarity, and shared work.",
      "The table: initiative, time, and other people’s strengths.",
      "The close: ownership, expectations, and how you leave a room.",
    ],
  },
};

export const TESTS: Record<TestId, { title: string; description: string; parameters: string[]; questions: Question[] }> = {
  interest: {
    title: "Interest Assessment",
    description: "Discover your core professional drivers using the RIASEC model.",
    parameters: ["Realistic", "Investigative", "Artistic", "Social", "Enterprising", "Conventional"],
    questions: []
  },
  skills: {
    title: "Skills & Aptitude",
    description: "Evaluate your cognitive strengths and technical potential.",
    parameters: ["Logical", "Numerical", "Verbal", "Spatial", "Mechanical", "Problem-solving"],
    questions: []
  },
  personality: {
    title: "Personality",
    description: "See how you naturally plan your work, focus on details, work with people, and handle daily challenges.",
    parameters: ["Openness", "Conscientiousness", "Extraversion", "Agreeableness", "Emotional stability"],
    questions: []
  },
  adaptability: {
    title: "Adaptability Quotient",
    description: "Measure your ability to thrive in changing environments.",
    parameters: ["Change", "Learning agility", "Resilience", "Uncertainty", "Initiative"],
    questions: []
  },
  'soft-skills': {
    title: "Soft Skills Matrix",
    description: "Analyze your interpersonal and communication effectiveness.",
    parameters: ["Communication", "Teamwork", "Decision-making", "Responsibility", "Leadership"],
    questions: []
  }
};
