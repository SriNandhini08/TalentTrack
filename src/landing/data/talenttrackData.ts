import {
  DimensionItem,
  JourneyStep,
  MappingStage,
  ReportMetric,
  ReportSectionTab,
  RiasecTheme,
  SampleCareerDirection,
} from '../types/talenttrack';

export const DIMENSIONS: DimensionItem[] = [
  {
    id: 'interests',
    index: '01',
    name: 'Interests',
    question: 'What sparks your curiosity?',
    summary:
      'The topics, ideas, and hands-on activities that keep you excited—even outside the classroom.',
    whatItReveals: [
      'Subjects and projects you naturally enjoy',
      'Whether you prefer building, investigating, designing, or helping',
      'What keeps you motivated over time',
    ],
    sampleReflectionPrompt:
      'If you had a free afternoon for a project of your own, what sounds most fun?',
    sampleOptions: [
      'Figuring out how a gadget, app, or science trick works',
      'Designing a poster, video, or creative story from scratch',
      'Organising a group game or helping a friend solve a challenge',
    ],
    pathwayTag: 'Investigative & Design',
  },
  {
    id: 'aptitude',
    index: '02',
    name: 'Aptitude',
    question: 'How do you solve problems?',
    summary:
      'How you reason with numbers, words, visuals, and patterns when you face something brand new.',
    whatItReveals: [
      'Your natural problem-solving strengths',
      'Where visual, logical, or verbal thinking comes easiest',
      'Simple ways to study smarter and feel more confident',
    ],
    sampleReflectionPrompt:
      'When you see a tricky puzzle for the first time, what do you usually do first?',
    sampleOptions: [
      'Break it into smaller steps and test one clue at a time',
      'Sketch a quick diagram or picture the pattern in my head',
      'Read the clues carefully and link them to something I know',
    ],
    pathwayTag: 'Analytical & Systems',
  },
  {
    id: 'personality',
    index: '03',
    name: 'Personality',
    question: 'What is your natural style?',
    summary:
      'Your everyday preferences—like quiet focus vs. lively teamwork, or clear plans vs. open creative freedom.',
    whatItReveals: [
      'The daily pace where you do your best work',
      'How you make decisions: by logic, values, or big ideas',
      'Whether you prefer solo focus or small-group energy',
    ],
    sampleReflectionPrompt:
      'On a week-long school project, which way of working helps you shine?',
    sampleOptions: [
      'Planning steps early and polishing the details steadily',
      'Brainstorming bold ideas first before locking in a plan',
      'Talking ideas through with friends and sharing roles',
    ],
    pathwayTag: 'Research & Strategy',
  },
  {
    id: 'adaptability',
    index: '04',
    name: 'Adaptability',
    question: 'How do you handle change?',
    summary:
      'How smoothly you adjust when plans shift, try fresh methods, and turn feedback into progress.',
    whatItReveals: [
      'Comfort when stepping into unfamiliar subjects or tools',
      'How you bounce back after a tough test or surprise',
      'Openness to trying a better approach mid-way',
    ],
    sampleReflectionPrompt:
      'If a project rule changes two days before the deadline, what is your usual reaction?',
    sampleOptions: [
      'Take a breath, check what still works, and adjust the plan',
      'Ask a few quick questions so the new goal is crystal clear',
      'Try a fresh angle even if it means redoing part of my work',
    ],
    pathwayTag: 'Enterprise & Leadership',
  },
  {
    id: 'soft-skills',
    index: '05',
    name: 'Soft Skills',
    question: 'How do you connect with others?',
    summary:
      'How clearly you share ideas, listen closely to teammates, and handle disagreements respectfully.',
    whatItReveals: [
      'Your natural strengths when explaining ideas out loud',
      'The role you naturally step into during group work',
      'Confidence in listening, presenting, and collaborating',
    ],
    sampleReflectionPrompt:
      'When two teammates disagree on an idea, what do you usually do?',
    sampleOptions: [
      'Listen to both sides and help find common ground',
      'Suggest testing both ideas quickly to see which works best',
      'Help structure the final presentation around our shared goal',
    ],
    pathwayTag: 'People & Communication',
  },
];

export const WHY_MATTERS_AREAS = [
  {
    id: 'interests',
    label: 'Interests',
    headline: 'Stay excited long after exams',
    detail:
      'Choosing subjects only for marks fades fast. Knowing what genuinely sparks your curiosity keeps motivation alive through high school and beyond.',
  },
  {
    id: 'strengths',
    label: 'Strengths',
    headline: 'See more than report-card marks',
    detail:
      'Tests capture memory on one day. Looking wider reveals practical, visual, and thinking talents that grades alone often miss.',
  },
  {
    id: 'learning',
    label: 'Problem-Solving',
    headline: 'Learn the way your mind works',
    detail:
      'Two students can reach the same answer in completely different ways. Knowing your style helps you pick subjects and study habits that fit naturally.',
  },
  {
    id: 'personality',
    label: 'Personality',
    headline: 'Find spaces where you thrive',
    detail:
      'Some students do their best thinking in quiet labs; others light up in busy creative teams. Your daily rhythm matters just as much as marks.',
  },
  {
    id: 'interpersonal',
    label: 'People & Change',
    headline: 'Be ready for a fast-changing world',
    detail:
      'Careers keep evolving. Understanding how you communicate and adapt in Grades 8–10 gives you a real head start.',
  },
];

export const MAPPING_STAGES: MappingStage[] = [
  {
    step: '01',
    title: 'UNDERSTAND',
    description: 'See your whole profile clearly.',
    outcome:
      'Bring together your interests, thinking style, personality, adaptability, and people skills in one simple view.',
  },
  {
    step: '02',
    title: 'CONNECT',
    description: 'Link who you are to real careers.',
    outcome:
      'See how traits work together—like pairing visual curiosity with logical problem-solving—to open up fitting career clusters.',
  },
  {
    step: '03',
    title: 'EXPLORE',
    description: 'Take smart, practical next steps.',
    outcome:
      'Explore school subjects, everyday mini-projects, and questions to ask mentors before locking in big stream choices.',
  },
];

export const CAREER_JOURNEY_STEPS: JourneyStep[] = [
  {
    id: 'self-discovery',
    label: 'Self-discovery',
    caption: 'Quick, engaging activities',
    detail:
      'Short, interactive tasks built for Grades 8–10—engaging to complete and nothing like a stressful school exam.',
  },
  {
    id: 'profile-insights',
    label: 'Profile Insights',
    caption: 'Your strengths made clear',
    detail:
      'All five dimensions come together in plain, everyday language so students and parents can read them effortlessly.',
  },
  {
    id: 'career-possibilities',
    label: 'Career Possibilities',
    caption: 'Paths worth exploring',
    detail:
      'Instead of boxing you into one job title, your profile opens up multiple exciting directions to discover.',
  },
  {
    id: 'further-exploration',
    label: 'Further Exploration',
    caption: 'Subjects & skills to try',
    detail:
      'Learn what real roles look like day to day, which subjects connect, and which habits are fun to build now.',
  },
  {
    id: 'next-steps',
    label: 'Next Steps',
    caption: 'Confident conversations',
    detail:
      'Leave with clear talking points for family discussions, school electives, and mentor chats.',
  },
];

export const RIASEC_THEMES: RiasecTheme[] = [
  {
    letter: 'R',
    name: 'Realistic',
    shortTag: 'Practical & Hands-On',
    description:
      'Loves working with tools, gadgets, nature, or real-world building where you can see and test what you make.',
    everydayExamples: [
      'Building robotics kits or fixing things around the house',
      'Science lab experiments, sports, or hands-on crafts',
    ],
    sampleScore: 35,
  },
  {
    letter: 'I',
    name: 'Investigative',
    shortTag: 'Curious & Analytical',
    description:
      'Loves asking "why" and "how", spotting patterns, researching deeply, and cracking tough puzzles with logic.',
    everydayExamples: [
      'Exploring science questions, coding logic, or data patterns',
      'Diving deep to understand how systems actually work',
    ],
    sampleScore: 10,
  },
  {
    letter: 'A',
    name: 'Artistic',
    shortTag: 'Creative & Expressive',
    description:
      'Loves original ideas, design, writing, music, or finding fresh ways to tell stories without rigid rules.',
    everydayExamples: [
      'Sketching designs, storytelling, photography, or music',
      'Turning ordinary class slides into memorable visual stories',
    ],
    sampleScore: 20,
  },
  {
    letter: 'S',
    name: 'Social',
    shortTag: 'Helpful & People-Focused',
    description:
      'Energised by teaching, listening, supporting friends, and working together to make things better for others.',
    everydayExamples: [
      'Explaining tricky topics patiently to classmates',
      'Volunteering, peer mentoring, or organising team activities',
    ],
    sampleScore: 35,
  },
  {
    letter: 'E',
    name: 'Enterprising',
    shortTag: 'Bold & Initiative-Driven',
    description:
      'Enjoys taking the lead, pitching fresh ideas, rallying teams, and turning plans into real action.',
    everydayExamples: [
      'Leading a school club event, debate, or student project',
      'Pitching ideas and motivating teammates toward a goal',
    ],
    sampleScore: 25,
  },
  {
    letter: 'C',
    name: 'Conventional',
    shortTag: 'Organised & Detail-Sharp',
    description:
      'Values clear plans, accuracy, tidy systems, and keeping schedules, budgets, or details running smoothly.',
    everydayExamples: [
      'Making clean study planners, checklists, or spreadsheets',
      'Spotting tiny details or mistakes others overlook',
    ],
    sampleScore: 25,
  },
];

export const REPORT_METADATA = {
  studentName: 'Sample Student',
  studentId: 'Redacted',
  assessmentRef: 'Redacted',
  status: 'Complete',
  hollandCode: 'RSE',
  strongestInterests: 'Realistic, Social, Enterprising',
  eligibleProfiles: 60,
  pdfUrl: '/assets/reports/TalentTrack_Career_Report_Sample.pdf',
};

export const REPORT_APTITUDE_METRICS: ReportMetric[] = [
  { label: 'Logical', score: 60.0 },
  { label: 'Numerical', score: 40.0 },
  { label: 'Verbal', score: 40.0 },
  { label: 'Spatial', score: 40.0 },
  { label: 'Problem Solving', score: 20.0 },
  { label: 'Mechanical', score: 0.0 },
];

export const REPORT_PERSONALITY_METRICS: ReportMetric[] = [
  { label: 'Emotional Stability', score: 66.7 },
  { label: 'Openness', score: 50.0 },
  { label: 'Conscientiousness', score: 50.0 },
  { label: 'Extraversion', score: 50.0 },
  { label: 'Agreeableness', score: 45.8 },
];

export const REPORT_ADAPTABILITY_METRICS: ReportMetric[] = [
  { label: 'Initiative', score: 53.9 },
  { label: 'Change', score: 52.9 },
  { label: 'Uncertainty', score: 50.0 },
  { label: 'Learning Agility', score: 35.7 },
  { label: 'Resilience', score: 33.3 },
];

export const REPORT_SOFT_SKILL_METRICS: ReportMetric[] = [
  { label: 'Teamwork', score: 50.0 },
  { label: 'Decision Making', score: 50.0 },
  { label: 'Responsibility', score: 41.7 },
  { label: 'Leadership', score: 41.7 },
  { label: 'Communication', score: 33.3 },
];

export const REPORT_TABS: ReportSectionTab[] = [
  { id: 'overview', label: 'Profile Overview' },
  { id: 'modules', label: '5 Module Scores' },
  { id: 'riasec', label: 'RIASEC (RSE)' },
  { id: 'aptitude', label: 'Aptitude' },
  { id: 'personality', label: 'Personality' },
  { id: 'adaptability', label: 'Adaptability' },
  { id: 'soft-skills', label: 'Soft Skills' },
  { id: 'careers', label: '5 Career Matches' },
  { id: 'pdf', label: 'Full 11-Page PDF' },
];

export const SAMPLE_CAREER_DIRECTIONS: SampleCareerDirection[] = [
  {
    rank: '01',
    title: 'Fintech and Quantitative Analyst',
    matchPct: '54.48%',
    field: 'Pure Science & Quantitative Research',
    streamRoute: 'PCM or Commerce with Maths → B.Sc Maths / CS or B.Com / BBA → fintech and quant courses',
    whatItIs:
      'These experts use maths and code to study money, markets, and risk—and build digital payment and finance tools.',
    firstStep:
      'Track a fake ₹10,000 investment in a Google Sheet for 2 weeks using a real share price. Calculate your daily gain or loss and draw a chart.',
    learningPath: [
      'Get strong in Maths (percentage, probability).',
      'Learn Excel and Python.',
      'Study finance basics, then try courses in statistics and data.',
    ],
    freeTools: [
      'Google Sheets',
      'Python',
      'Khan Academy (Finance & Capital Markets)',
      'Zerodha Varsity',
    ],
    ugColleges: [
      'IIT Bombay / Kharagpur',
      'Indian Statistical Institute, Kolkata',
      'Chennai Mathematical Institute',
      'BITS Pilani',
      'IIM Indore (IPM)',
    ],
    pgColleges: [
      'Carnegie Mellon (Computational Finance)',
      'Imperial College London',
      'ETH Zurich',
      'University of Oxford',
      'Columbia University',
    ],
    skillGapNote: 'Mapped strengths: Logical (60/100), Decision-making (50/100).',
    developmentPriority: 'Low',
  },
  {
    rank: '02',
    title: 'Data Analyst',
    matchPct: '54.01%',
    field: 'Engineering & Technology',
    streamRoute: 'PCM or Commerce with Maths → B.Sc / BCA / B.Com + analytics skills',
    whatItIs:
      'A data analyst finds answers inside numbers—like which product sells best or why customers leave.',
    firstStep:
      'Collect data from your own life for one week (study hours, steps, or screen time) in Google Sheets. Make one chart and write 3 things it tells you.',
    learningPath: [
      'Master Excel / Google Sheets.',
      'Learn SQL and basic Python.',
      'Learn a chart tool like Power BI or Tableau Public and build a mini portfolio.',
    ],
    freeTools: [
      'Google Sheets & Excel',
      'Kaggle Learn',
      'Tableau Public',
      'Microsoft Power BI Desktop',
    ],
    ugColleges: [
      'IIT Madras (BS in Data Science)',
      'Indian Statistical Institute, Kolkata',
      'Chennai Mathematical Institute',
      'Christ University, Bengaluru',
      'NMIMS, Mumbai',
    ],
    pgColleges: [
      'Columbia University',
      'University of Michigan',
      'UCL London',
      'University of Edinburgh',
      'Monash University',
    ],
    skillGapNote: 'Build Communication (33.33/100) by documenting and presenting a low-risk prototype or chart findings.',
    developmentPriority: 'Medium',
  },
  {
    rank: '03',
    title: 'Policy Analyst',
    matchPct: '54.01%',
    field: 'Law, Governance & Security',
    streamRoute: 'Humanities → BA Economics / Political Science → MPP / MA',
    whatItIs:
      'A policy analyst studies public problems like pollution or education and suggests the best government solutions.',
    firstStep:
      'Pick a local problem (like garbage or traffic). Find facts and data, write 3 possible solutions, and say which is best and why.',
    learningPath: [
      'Build strong reading and writing skills.',
      'Learn basic Economics and Political Science.',
      'Pursue a BA followed by a public policy master’s.',
    ],
    freeTools: [
      'Our World in Data',
      'Google Sheets',
      'PRS Legislative Research',
      'World Bank Open Data',
    ],
    ugColleges: [
      'Ashoka University, Sonipat',
      'Hindu College / LSR, New Delhi',
      'Presidency University, Kolkata',
      'Azim Premji University, Bengaluru',
      'Loyola College, Chennai',
    ],
    pgColleges: [
      'Harvard Kennedy School',
      'London School of Economics',
      'University of Oxford (Blavatnik)',
      'Princeton (SPIA)',
      'Sciences Po, Paris',
    ],
    skillGapNote: 'Grow Communication (33.33/100) by writing a balanced brief comparing two public-policy options.',
    developmentPriority: 'Medium',
  },
  {
    rank: '04',
    title: 'Space Scientist / Aerospace Researcher',
    matchPct: '53.35%',
    field: 'Pure Science & Quantitative Research',
    streamRoute: 'PCM → JEE / IISER → B.Tech Aerospace or B.Sc Physics → ISRO / private space-tech',
    whatItIs:
      'These experts study space and build rockets and satellites.',
    firstStep:
      'Use the free app Stellarium to find 3 planets or stars from your terrace this week. Write down their names and when you saw them.',
    learningPath: [
      'Master Physics and Maths.',
      'Take PCM in Class 11–12.',
      'Complete an Aerospace or Physics degree and join a rocketry or astronomy club.',
    ],
    freeTools: [
      'Stellarium',
      'NASA Space Place',
      'Kerbal Space Program (demo)',
      'PhET & NPTEL aerospace courses',
    ],
    ugColleges: [
      'IIST Thiruvananthapuram',
      'IIT Kanpur / Bombay / Madras',
      'MIT (Anna University), Chennai',
      'Indian Institute of Science (IISc)',
    ],
    pgColleges: [
      'MIT (AeroAstro)',
      'Caltech',
      'TU Delft',
      'Imperial College London',
      'Lulea University of Technology',
    ],
    skillGapNote: 'Strengthen Learning Agility (35.71/100) by reproducing a simple public-data investigation with a methods note.',
    developmentPriority: 'Medium',
  },
  {
    rank: '05',
    title: 'Economist',
    matchPct: '51.97%',
    field: 'Commerce, Finance & Business',
    streamRoute: 'Commerce with Maths or Humanities with Maths → BA / B.Sc Economics → MA',
    whatItIs:
      'An economist studies how people, businesses, and governments use money and resources, and suggests better choices.',
    firstStep:
      'Pick one price change you noticed (like onions or petrol). Find out why it changed using news and one data chart, and explain it in 5 lines.',
    learningPath: [
      'Get comfortable with Maths and graphs.',
      'Take Economics in Class 11–12.',
      'Do BA/B.Sc Economics, then an MA in Economics.',
    ],
    freeTools: [
      'Our World in Data',
      'Khan Academy (Economics)',
      'World Bank Open Data',
      'Google Sheets',
    ],
    ugColleges: [
      "St. Stephen's College, New Delhi",
      'Hindu College, New Delhi',
      'Presidency University, Kolkata',
      'Ashoka University, Sonipat',
      'Loyola College, Chennai',
    ],
    pgColleges: [
      'MIT',
      'University of Chicago',
      'London School of Economics',
      'University of Oxford',
      'University of Warwick',
    ],
    skillGapNote: 'Grow Communication (33.33/100) by creating a simple budget or market analysis with clear assumptions.',
    developmentPriority: 'Medium',
  },
];
