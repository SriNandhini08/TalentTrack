# Scoring key v2 — human review register

> Review-only artifact generated from the checked-in question bank and scoring key. It does not approve the key, certify any answer, or endorse a career mapping.

## Current decision state

- Key: `talenttrack-v2-150-staging-option-a`; status **approved**; review metadata is present.
- The key has 150 entries for 150 questions; 150 entries are labeled scored and 0 are explicitly blocked.
- Structural validator: **valid**; ready for scoring: **yes**.

- No item-level validator blocker is present in this checkout because no entry is explicitly blocked. This does not establish that the currently scored mappings are correct.
- Human review remains required for all 150 entries; see the complete register below.
- The question-art helper has 5 unresolved path(s): skills/17 (D17 → /question-assets/D17); skills/18 (D18 → /question-assets/D18); skills/19 (D19 → /question-assets/D19); skills/20 (D20 → /question-assets/D20); skills/23 (D23 → /question-assets/D23). The helper is not currently wired to the assessment UI.
- The key references `TalentTrack_V2_Question_Bank_150.xlsx` as evidence, but that artifact is absent from this checkout. The CSV and key are the only question/scoring sources compared here.
- Feature coverage: interest_realistic (20); interest_investigative (20); interest_artistic (20); interest_social (20); interest_enterprising (20); interest_conventional (20); aptitude_logical (5); aptitude_numerical (5); aptitude_verbal (5); aptitude_spatial (5); aptitude_mechanical (5); aptitude_problem_solving (5); personality_openness (6); personality_conscientiousness (6); personality_extraversion (6); personality_agreeableness (6); personality_emotional_stability (6); adaptability_change (6); adaptability_learning_agility (6); adaptability_resilience (6); adaptability_uncertainty (6); adaptability_initiative (6); soft_communication (6); soft_teamwork (6); soft_decision_making (6); soft_responsibility (6); soft_leadership (6).
- Scoring formulas in code: interest/aptitude use contribution or correct-answer ratios; personality uses directed 1–5 Likert values; adaptability/soft skills normalize rubric values across observed bounds. Module minimums are 24, 4, 5, 5, and 5 valid answers respectively.
- Career engine: 60 profiles ({"PROVISIONAL":60}); provisional module weights {"interest":40,"aptitude":30,"personality":10,"adaptability":10,"softSkills":10}.
- All 60 career profiles remain provisional; the matcher’s weights and scores are deterministic implementation choices, not validated career evidence.

## Questions requiring human review

Each entry below is included because a structurally valid mapping is not a psychometrically or subject-matter-approved mapping. Current rationales and option scores are reproduced as proposals, not confirmed answers.

## interest

Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/1 — Realistic

**Question:** Your school is organising its annual day. Which activity would you most enjoy?

**Options:** A: Look after younger students and help them feel comfortable at the event. · B: Approach local businesses and persuade them to sponsor the event. · C: Create an original stage backdrop and visual theme for the event. · D: Prepare the schedule and keep attendance lists and event records in order.

**Current key mapping (unverified):** Proposed features ["interest_social","interest_enterprising","interest_artistic","interest_conventional"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q01.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/2 — Realistic

**Question:** Your class gets a free period to do any activity it chooses. What would you most like to do?

**Options:** A: Write a short original skit and decide how it should look and sound. · B: Propose a class challenge and persuade everyone to take part in it. · C: Set up a quick experiment or puzzle to find out how something works. · D: Sit with classmates who are stuck and help them understand a topic.

**Current key mapping (unverified):** Proposed features ["interest_artistic","interest_enterprising","interest_investigative","interest_social"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q02.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/3 — Realistic

**Question:** Your school fair needs stalls and games. Which job would you take?

**Options:** A: Build and set up the wooden frames and stands for the stalls. · B: Run a stall as the seller and persuade visitors to buy from it. · C: Design the posters, signboards and decorations for the stalls. · D: Maintain the stock list and record every sale during the fair.

**Current key mapping (unverified):** Proposed features ["interest_realistic","interest_enterprising","interest_artistic","interest_conventional"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q03.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/4 — Realistic

**Question:** Your school is starting a new library corner. Which task appeals to you most?

**Options:** A: Help younger students choose books and show them how to use the corner. · B: Survey students to find out which topics they read most and why. · C: Catalogue every book, label the shelves and keep the borrowing register. · D: Assemble the shelves and reading tables and fix them firmly in place.

**Current key mapping (unverified):** Proposed features ["interest_social","interest_investigative","interest_conventional","interest_realistic"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q04.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/5 — Realistic

**Question:** Your school wants to reduce its water use. Which part would you choose?

**Options:** A: Lead a campaign that convinces students and staff to change their habits. · B: Fit water-saving taps and repair leaking pipes around the school. · C: Measure usage across the school and work out where most water is wasted. · D: Talk with younger students and help them understand why saving water matters.

**Current key mapping (unverified):** Proposed features ["interest_enterprising","interest_realistic","interest_investigative","interest_social"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q05.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/6 — Investigative

**Question:** Your class is making a project video on a science topic. Which role would you choose?

**Options:** A: Plan the look of the video and create original graphics and visuals. · B: Prepare the shot list and keep the schedule, files and tasks organised. · C: Research the topic in depth and check the science behind each scene. · D: Take charge of the project, set the targets and get the team to follow them.

**Current key mapping (unverified):** Proposed features ["interest_artistic","interest_conventional","interest_investigative","interest_enterprising"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q06.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/7 — Investigative

**Question:** A robotics club is preparing for an inter-school competition. Which job would you prefer?

**Options:** A: Maintain the parts inventory and keep records of every test run. · B: Coach newer members and help them learn the basics of the robot. · C: Negotiate with organisers for better time slots and sponsorship for the team. · D: Assemble and wire the robot and keep it running during the matches.

**Current key mapping (unverified):** Proposed features ["interest_conventional","interest_social","interest_enterprising","interest_realistic"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q07.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/8 — Investigative

**Question:** Your school is setting up a science exhibition. Which activity would you pick?

**Options:** A: Build working models and demonstrations from tools and materials. · B: Design an eye-catching layout and display for the exhibits. · C: Persuade teachers, parents and students to attend and support the exhibition. · D: Guide visitors through the exhibits and patiently answer their questions.

**Current key mapping (unverified):** Proposed features ["interest_realistic","interest_artistic","interest_enterprising","interest_social"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q08.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/9 — Investigative

**Question:** You get the chance to join a school technology project. What would you want to do?

**Options:** A: Investigate why the prototype fails and test different explanations. · B: Document each step, version and change in an organised project log. · C: Put the prototype together and operate it with tools and components. · D: Come up with an original concept and sketch the product design.

**Current key mapping (unverified):** Proposed features ["interest_investigative","interest_conventional","interest_realistic","interest_artistic"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q09.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/10 — Investigative

**Question:** A greenhouse has been set up in your school. Which activity would you enjoy?

**Options:** A: Compare how different plants grow under varied light and water conditions. · B: Design the layout and decorative planters for the greenhouse area. · C: Dig, plant, water and maintain the beds and the equipment. · D: Teach younger students how to look after the plants.

**Current key mapping (unverified):** Proposed features ["interest_investigative","interest_artistic","interest_realistic","interest_social"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q10.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/11 — Artistic

**Question:** Your family's electricity bill has suddenly gone up. What would you most like to do?

**Options:** A: Compare past bills and appliance use to find what caused the rise. · B: Note each meter reading in a sheet and file the bills month by month. · C: Design a fun chart for the fridge that reminds everyone to save power. · D: Talk to family members and help them understand how to use less power.

**Current key mapping (unverified):** Proposed features ["interest_investigative","interest_conventional","interest_artistic","interest_social"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q11.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/12 — Artistic

**Question:** A neighbour asks for help with a messy storage room. Which job would you take?

**Options:** A: Plan a fresh look for the room and choose the colours and arrangement. · B: Fix the shelves, replace broken fittings and move the heavy items. · C: Sort items into groups, label the boxes and list what is stored. · D: Take charge, set a plan and a deadline and get others to follow it.

**Current key mapping (unverified):** Proposed features ["interest_artistic","interest_realistic","interest_conventional","interest_enterprising"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q12.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/13 — Artistic

**Question:** Your street has a problem with rubbish piling up. What would you do?

**Options:** A: Start a neighbourhood drive and convince residents to join in. · B: Create posters and slogans that make people stop and think. · C: Visit households and help older residents sort and dispose of waste. · D: Build sturdy bins and put them up at key spots along the street.

**Current key mapping (unverified):** Proposed features ["interest_enterprising","interest_artistic","interest_social","interest_realistic"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q13.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/14 — Artistic

**Question:** The shared computer in your school lab keeps running slowly. What would you prefer to do?

**Options:** A: List all the installed programmes and clean up the files in an orderly way. · B: Try different settings to discover what is slowing it down. · C: Open it up, check the hardware and replace or fix the faulty parts. · D: Present a case to the school and convince them to buy a better computer.

**Current key mapping (unverified):** Proposed features ["interest_conventional","interest_investigative","interest_realistic","interest_enterprising"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q14.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/15 — Artistic

**Question:** You are planning a trip for your family. Which part would you enjoy most?

**Options:** A: Research places and compare options to work out the best route. · B: Pack the vehicle, check the tyres and handle the practical set-up. · C: Keep everyone comfortable and make sure each person enjoys the trip. · D: Book tickets, prepare the itinerary and keep all the documents in order.

**Current key mapping (unverified):** Proposed features ["interest_investigative","interest_realistic","interest_social","interest_conventional"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q15.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/16 — Social

**Question:** Your neighbourhood is running a health camp for residents. Which role would you choose?

**Options:** A: Register residents, schedule time slots and maintain the camp records. · B: Collect and study the camp data to see which health issues are most common. · C: Help patients feel at ease and guide them to the right counters. · D: Approach local clinics and persuade them to take part and support the camp.

**Current key mapping (unverified):** Proposed features ["interest_conventional","interest_investigative","interest_social","interest_enterprising"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q16.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/17 — Social

**Question:** Your class decides to help a nearby village school. What would you like to do?

**Options:** A: Lead the fund-raising effort and persuade people to donate. · B: Study what the school needs most by visiting and collecting information. · C: Spend time teaching and encouraging the children there. · D: Paint a mural or create decorations that brighten the school.

**Current key mapping (unverified):** Proposed features ["interest_enterprising","interest_investigative","interest_social","interest_artistic"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q17.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/18 — Social

**Question:** A local festival needs volunteers from your school. Which task would you take?

**Options:** A: Design the festival banners, stage decor and costumes. · B: Welcome visitors and help families and elders find their way around. · C: Manage the volunteer lists, shifts and sign-in records. · D: Set up the lighting, sound equipment and stage structures.

**Current key mapping (unverified):** Proposed features ["interest_artistic","interest_social","interest_conventional","interest_realistic"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q18.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/19 — Social

**Question:** Your community wants to clean and restore a neglected lake. Which part would interest you?

**Options:** A: Work outdoors with tools to clear the banks and repair the fencing. · B: Test water samples and investigate what is polluting the lake. · C: Persuade officials and residents to back the project and speak for it. · D: Keep a schedule of work days and record volunteer hours and expenses.

**Current key mapping (unverified):** Proposed features ["interest_realistic","interest_investigative","interest_enterprising","interest_conventional"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q19.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/20 — Social

**Question:** A community centre is starting a weekend workshop series. What would you like to do?

**Options:** A: Set up the workshop tools and equipment and keep them working. · B: Promote the series around town and persuade people to sign up. · C: Plan creative sessions in art, music or craft for the participants. · D: Survey residents to learn which workshop topics would be most useful.

**Current key mapping (unverified):** Proposed features ["interest_realistic","interest_enterprising","interest_artistic","interest_investigative"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q20.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/21 — Enterprising

**Question:** You have a free weekend and want to start a new hobby. Which would you most enjoy?

**Options:** A: Read, explore and run small experiments to understand why something happens. · B: Teach a friend a game or skill you enjoy and encourage them. · C: Start a small venture selling something you made and look for customers. · D: Build a well-organised collection and keep a catalogue of every item.

**Current key mapping (unverified):** Proposed features ["interest_investigative","interest_social","interest_enterprising","interest_conventional"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q21.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/22 — Enterprising

**Question:** You want to share something about your culture with others. What would you do?

**Options:** A: Create a short film or artwork that expresses it in your own style. · B: Welcome friends to join in and explain it patiently to anyone curious. · C: Compile an organised record of traditions, dates and recipes. · D: Research the history behind a tradition and trace where it came from.

**Current key mapping (unverified):** Proposed features ["interest_artistic","interest_social","interest_conventional","interest_investigative"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q22.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/23 — Enterprising

**Question:** You are asked to set up a small club around a shared interest. Which job would you pick?

**Options:** A: Keep the member list, meeting notes and contribution records. · B: Recruit members and persuade the school to support the club. · C: Make new members feel included and help them settle in. · D: Arrange the equipment and set up the space for each meeting.

**Current key mapping (unverified):** Proposed features ["interest_conventional","interest_enterprising","interest_social","interest_realistic"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q23.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/24 — Enterprising

**Question:** A friend is putting together a school magazine. Which task would you prefer?

**Options:** A: Encourage contributors and help them feel confident about their writing. · B: Operate the printer and bind the finished copies by hand. · C: Track deadlines, proofread every page and file the submissions. · D: Design the cover and page layouts in an original style.

**Current key mapping (unverified):** Proposed features ["interest_social","interest_realistic","interest_conventional","interest_artistic"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q24.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/25 — Enterprising

**Question:** You are free to spend an evening on a personal project. What would you choose?

**Options:** A: Plan a small business idea and pitch it to your family. · B: Write a song, story or comic based on your own idea. · C: Repair or build something useful for your home with tools. · D: Dig into a puzzle or question you are curious about and look for answers.

**Current key mapping (unverified):** Proposed features ["interest_enterprising","interest_artistic","interest_realistic","interest_investigative"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q25.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/26 — Conventional

**Question:** Your team is preparing a group presentation. Which role would you prefer?

**Options:** A: Support teammates who feel unsure and help them prepare. · B: Organise the slides, notes and timeline so that nothing is missed. · C: Lead the team's plan and persuade everyone to follow it. · D: Create the visual style and original ideas for the slides.

**Current key mapping (unverified):** Proposed features ["interest_social","interest_conventional","interest_enterprising","interest_artistic"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q26.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/27 — Conventional

**Question:** Your class is planning a two-day study trip. What would you like to do?

**Options:** A: Negotiate with the travel provider and set the plan for the group. · B: Draw up the itinerary, budget sheet and attendance checklist. · C: Research the places and prepare interesting facts about each stop. · D: Design the trip logo, badges and a memory scrapbook for the class.

**Current key mapping (unverified):** Proposed features ["interest_enterprising","interest_conventional","interest_investigative","interest_artistic"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q27.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/28 — Conventional

**Question:** A group project needs a working prototype. Which part would you take on?

**Options:** A: Build and assemble the prototype and keep it working. · B: Support teammates who are struggling and help them contribute. · C: Test the prototype under different conditions and analyse the results. · D: Pitch the prototype to teachers and persuade them to back it.

**Current key mapping (unverified):** Proposed features ["interest_realistic","interest_social","interest_investigative","interest_enterprising"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q28.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/29 — Conventional

**Question:** Your class is running a quiz competition. Which responsibility would you choose?

**Options:** A: Keep the score sheets and publish the results without mistakes. · B: Create the look, props and presentation style for the quiz rounds. · C: Set up the buzzers, projector and sound system and operate them. · D: Frame challenging questions and check the answers through research.

**Current key mapping (unverified):** Proposed features ["interest_conventional","interest_artistic","interest_realistic","interest_investigative"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q29.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

### interest/30 — Conventional

**Question:** A new student joins your team halfway through a project. What would you do?

**Options:** A: Spend time with them and help them feel part of the team. · B: Hand them a tool kit and let them start building the next part. · C: Invite them to suggest original ideas and design directions. · D: Ask them to look into an open problem and report what they find.

**Current key mapping (unverified):** Proposed features ["interest_social","interest_realistic","interest_artistic","interest_investigative"] with option contributions [{"optionIndex":0,"values":[1,0,0,0]},{"optionIndex":1,"values":[0,1,0,0]},{"optionIndex":2,"values":[0,0,1,0]},{"optionIndex":3,"values":[0,0,0,1]}].

**Key rationale (unverified):** Selecting an option adds one point to its mapped RIASEC dimension.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/interest/q30.svg` (file exists: true).

**Review action:** Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.

## skills

Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/1 — Logical

**Question:** Find the next number in the sequence.<br>3, 6, 12, 24, __

**Options:** A: 36 · B: 42 · C: 48 · D: 52

**Current key mapping (unverified):** Proposed correct option index 2 (C); target aptitude_logical.

**Key rationale (unverified):** Each term doubles: 24 x 2 = 48.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output `/question-assets/aptitude/logical/q02.svg` (file exists: true).

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/2 — Logical

**Question:** If all roses are flowers and some flowers fade quickly, which statement must be true?

**Options:** A: All flowers are roses. · B: All roses are flowers. · C: All roses fade quickly. · D: No roses fade quickly.

**Current key mapping (unverified):** Proposed correct option index 1 (B); target aptitude_logical.

**Key rationale (unverified):** 'All roses are flowers' is given directly; the others are not supported by the premises.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output `/question-assets/aptitude/numerical/q02.svg` (file exists: true).

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/3 — Logical

**Question:** Find the next letter in the series.<br>B, D, G, K, P, __

**Options:** A: V · B: U · C: W · D: X

**Current key mapping (unverified):** Proposed correct option index 0 (A); target aptitude_logical.

**Key rationale (unverified):** Gaps between letters grow by 1 each time: +2, +3, +4, +5, then +6. P is the 16th letter; 16 + 6 = 22 = V.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output `/question-assets/aptitude/verbal/q01.svg` (file exists: true).

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/4 — Logical

**Question:** Five friends sit in a row facing the stage. Mira sits to the left of Nila. Omar sits to the right of Nila. Pia sits between Mira and Nila. Quin sits at the extreme right end. Who sits second from the right?

**Options:** A: Mira · B: Nila · C: Pia · D: Omar

**Current key mapping (unverified):** Proposed correct option index 3 (D); target aptitude_logical.

**Key rationale (unverified):** Mira < Pia < Nila < Omar < Quin from left to right, so the second from the right is Omar.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output `/question-assets/aptitude/logical/q05.svg` (file exists: true).

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/5 — Logical

**Question:** A sequence follows a pattern: 2, 5, 10, 17, 26, __. What comes next?

**Options:** A: 35 · B: 36 · C: 37 · D: 38

**Current key mapping (unverified):** Proposed correct option index 2 (C); target aptitude_logical.

**Key rationale (unverified):** Terms are n squared + 1 (2, 5, 10, 17, 26); next is 6 squared + 1 = 37. Differences are 3, 5, 7, 9, 11.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output `/question-assets/aptitude/verbal/q01.svg` (file exists: true).

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/6 — Numerical

**Question:** A notebook costs ₹40 and a pen costs ₹15. Meena buys 3 notebooks and 2 pens. How much does she pay?

**Options:** A: ₹135 · B: ₹150 · C: ₹165 · D: ₹180

**Current key mapping (unverified):** Proposed correct option index 1 (B); target aptitude_numerical.

**Key rationale (unverified):** 3 x 40 + 2 x 15 = 120 + 30 = â‚¹150.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output none.

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/7 — Numerical

**Question:** After a 20% discount, a shirt costs ₹1,200. What was its original price?

**Options:** A: ₹1,400 · B: ₹1,440 · C: ₹1,500 · D: ₹1,600

**Current key mapping (unverified):** Proposed correct option index 2 (C); target aptitude_numerical.

**Key rationale (unverified):** â‚¹1,200 is 80% of the original, so original = 1,200 / 0.8 = â‚¹1,500. (â‚¹1,440 is the trap of adding 20% to the sale price.)

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output none.

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/8 — Numerical

**Question:** Ravi can paint a wall in 6 hours and Meena can paint it in 3 hours. Working together at these rates, how long will they take?

**Options:** A: 1.5 hours · B: 2 hours · C: 3 hours · D: 4.5 hours

**Current key mapping (unverified):** Proposed correct option index 1 (B); target aptitude_numerical.

**Key rationale (unverified):** In one hour they paint 1/6 + 1/3 = 1/2 of the wall, so they need 2 hours.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output none.

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/9 — Numerical

**Question:** A bus travels 60 km at 30 km/h and then returns the same 60 km at 60 km/h. What is its average speed for the whole trip?

**Options:** A: 40 km/h · B: 45 km/h · C: 50 km/h · D: 60 km/h

**Current key mapping (unverified):** Proposed correct option index 0 (A); target aptitude_numerical.

**Key rationale (unverified):** Time = 60/30 + 60/60 = 2 + 1 = 3 hours for 120 km, so average speed = 40 km/h. (45 is the trap of averaging the two speeds.)

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output none.

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/10 — Numerical

**Question:** The ratio of boys to girls in a class is 3 : 2. When 6 more girls join, the numbers of boys and girls become equal. How many students were in the class originally?

**Options:** A: 20 · B: 25 · C: 30 · D: 36

**Current key mapping (unverified):** Proposed correct option index 2 (C); target aptitude_numerical.

**Key rationale (unverified):** Let boys = 3k and girls = 2k. Then 2k + 6 = 3k, so k = 6 and the class had 5k = 30 students.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output none.

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/11 — Verbal

**Question:** Choose the word closest in meaning to "reluctant".

**Options:** A: Careless · B: Eager · C: Anxious · D: Unwilling

**Current key mapping (unverified):** Proposed correct option index 3 (D); target aptitude_verbal.

**Key rationale (unverified):** Reluctant means unwilling or hesitant to do something.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output `/question-assets/aptitude/spatial/spatial-02-matrix.svg` (file exists: true).

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/12 — Verbal

**Question:** Complete the analogy.<br>Thermometer : Temperature :: Ruler : __

**Options:** A: Weight · B: Time · C: Length · D: Volume

**Current key mapping (unverified):** Proposed correct option index 2 (C); target aptitude_verbal.

**Key rationale (unverified):** A thermometer measures temperature; a ruler measures length.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output `/question-assets/aptitude/mechanical/mechanical-01-gears.svg` (file exists: true).

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/13 — Verbal

**Question:** Choose the word that does not belong with the others.

**Options:** A: Sprint · B: Whisper · C: Jog · D: Stroll

**Current key mapping (unverified):** Proposed correct option index 1 (B); target aptitude_verbal.

**Key rationale (unverified):** Sprint, jog and stroll are ways of moving on foot; whisper is a way of speaking.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output `/question-assets/aptitude/logical/q02.svg` (file exists: true).

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/14 — Verbal

**Question:** Read the passage.<br>"Solar panels turn sunlight into electricity, but their output drops sharply on cloudy days and is zero at night. For this reason many homes with solar panels also keep a battery or stay connected to the main power grid."<br>Which conclusion is best supported by the passage?

**Options:** A: Homes with solar panels often need a backup source of power. · B: Solar panels cannot work in any weather. · C: Batteries are cheaper than the main power grid. · D: People should avoid using solar panels.

**Current key mapping (unverified):** Proposed correct option index 0 (A); target aptitude_verbal.

**Key rationale (unverified):** The passage says output falls on cloudy days and at night and that homes keep a battery or grid connection, so a backup source is often needed. The other options are not stated or are too extreme.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output none.

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/15 — Verbal

**Question:** The manager's instructions were so ambiguous that the team understood them in three different ways. In this sentence, "ambiguous" means:

**Options:** A: Very detailed · B: Open to more than one meaning · C: Completely wrong · D: Rude and impolite

**Current key mapping (unverified):** Proposed correct option index 1 (B); target aptitude_verbal.

**Key rationale (unverified):** Something ambiguous can be interpreted in more than one way, as the sentence shows.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output `/question-assets/aptitude/verbal/q01.svg` (file exists: true).

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/16 — Spatial

**Question:** A solid cube is painted red on all six faces and then cut into 27 equal small cubes (3 x 3 x 3). How many small cubes have exactly two faces painted red?

**Options:** A: 12 · B: 6 · C: 8 · D: 24

**Current key mapping (unverified):** Proposed correct option index 0 (A); target aptitude_spatial.

**Key rationale (unverified):** Cubes with exactly two painted faces lie on the edges but not at the corners: 1 per edge x 12 edges = 12. (8 corner cubes have three painted faces; 6 face-centre cubes have one.)

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output `/question-assets/aptitude/logical/q05.svg` (file exists: true).

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/17 — Spatial

**Question:** Which shape completes the pattern?<br>(See diagram D17: 3 x 3 matrix, bottom-right cell missing.)

**Options:** A: Arrow pointing right · B: Arrow pointing down · C: Arrow pointing up · D: Arrow pointing left

**Current key mapping (unverified):** Proposed correct option index 2 (C); target aptitude_spatial.

**Key rationale (unverified):** Each arrow turns 90 degrees clockwise from the cell to its left, and each row starts one step further round than the row above (up, right, down / right, down, left / down, left, ?). Continuing clockwise from down, then left, gives up.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference `D17`; helper output `/question-assets/D17` (file exists: false).

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/18 — Spatial

**Question:** Cube Rotation<br>A cube has six differently coloured faces: Top - Red, Front - Blue, Right - Green, Bottom - Yellow, Back - White, Left - Orange. The cube is rotated forward by 90°, so that the top face (Red) moves to the front face. Which colour will now be on the top face?<br>(See diagram D18.)

**Options:** A: Orange · B: White · C: Green · D: Yellow

**Current key mapping (unverified):** Proposed correct option index 1 (B); target aptitude_spatial.

**Key rationale (unverified):** Forward 90-degree rotation: Top -> Front, Front -> Bottom, Bottom -> Back, Back -> Top. The new top is the old back face = White.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference `D18`; helper output `/question-assets/D18` (file exists: false).

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/19 — Spatial

**Question:** Paper Folding<br>A square sheet of paper is folded once along its horizontal centre line, with the bottom half folded upward over the top half. A semicircular cut is made along the folded edge, exactly at the centre of the sheet. When the paper is unfolded, which pattern will appear?<br>(See diagram D19.)

**Options:** A: One complete circular hole at the centre of the sheet. · B: Two separate circular holes. · C: Four circular holes at the corners. · D: One rectangular hole.

**Current key mapping (unverified):** Proposed correct option index 0 (A); target aptitude_spatial.

**Key rationale (unverified):** The semicircle sits on the fold. Unfolding mirrors it across the fold line and joins the two halves into one full circle at the centre.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference `D19`; helper output `/question-assets/D19` (file exists: false).

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/20 — Spatial

**Question:** Cube Net<br>A cube net contains six labelled squares: B is in the centre; A is directly above B; C is directly below B; D is directly left of B; E is directly right of B; F is directly right of E. When the net is folded into a cube, which pair of faces will be opposite each other?<br>(See diagram D20.)

**Options:** A: A and B · B: D and B · C: E and F · D: B and F

**Current key mapping (unverified):** Proposed correct option index 3 (D); target aptitude_spatial.

**Key rationale (unverified):** The row D-B-E-F wraps into a belt around the cube, so D is opposite E and B is opposite F; A (above B) is opposite C. Only 'B and F' is correct.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference `D20`; helper output `/question-assets/D20` (file exists: false).

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/21 — Mechanical

**Question:** Gear A has 20 teeth and drives gear B, which has 40 teeth. If gear A makes 60 complete turns, how many turns does gear B make?

**Options:** A: 15 · B: 30 · C: 60 · D: 120

**Current key mapping (unverified):** Proposed correct option index 1 (B); target aptitude_mechanical.

**Key rationale (unverified):** Gear A passes 20 x 60 = 1,200 teeth; gear B has 40 teeth, so it turns 1,200 / 40 = 30 times.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output `/question-assets/aptitude/verbal/q03.svg` (file exists: true).

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/22 — Mechanical

**Question:** A lever is balanced with a 40 N load placed 0.5 m from the fulcrum. What effort is needed on the other side, 2 m from the fulcrum, to balance it?

**Options:** A: 10 N · B: 20 N · C: 5 N · D: 80 N

**Current key mapping (unverified):** Proposed correct option index 0 (A); target aptitude_mechanical.

**Key rationale (unverified):** Balance needs load x distance = effort x distance: 40 x 0.5 = 20, so effort = 20 / 2 = 10 N.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output `/question-assets/aptitude/numerical/q04.svg` (file exists: true).

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/23 — Mechanical

**Question:** Which pulley arrangement generally requires less effort to lift a load, assuming ideal pulleys?<br>(See diagram D23.)

**Options:** A: Fixed pulley only · B: Movable pulley arrangement · C: Both always require identical effort. · D: Neither can lift a load.

**Current key mapping (unverified):** Proposed correct option index 1 (B); target aptitude_mechanical.

**Key rationale (unverified):** A movable pulley shares the load across two rope segments, roughly halving the effort; a fixed pulley only changes direction.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference `D23`; helper output `/question-assets/D23` (file exists: false).

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/24 — Mechanical

**Question:** Two identical bulbs are connected in series to a battery and both glow. One bulb is unscrewed from its holder. What happens to the other bulb?

**Options:** A: It continues to glow with the same brightness. · B: It glows brighter. · C: It glows dimmer. · D: It goes off.

**Current key mapping (unverified):** Proposed correct option index 3 (D); target aptitude_mechanical.

**Key rationale (unverified):** In a series circuit there is only one path; removing one bulb breaks the circuit, so no current flows and the other bulb goes off.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output `/question-assets/aptitude/logical/q03.svg` (file exists: true).

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/25 — Mechanical

**Question:** In an ideal hydraulic press, a force of 10 N acts on a small piston of area 2 cm². The large piston has an area of 20 cm². What force does the large piston exert?

**Options:** A: 10 N · B: 50 N · C: 100 N · D: 200 N

**Current key mapping (unverified):** Proposed correct option index 2 (C); target aptitude_mechanical.

**Key rationale (unverified):** Pressure is the same everywhere: 10 / 2 = F / 20, so F = 100 N.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output none.

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/26 — Problem-solving

**Question:** You have 8 coins that look identical, but one is slightly heavier than the others. Using a balance scale, what is the smallest number of weighings that guarantees finding the heavy coin?

**Options:** A: 4 · B: 3 · C: 1 · D: 2

**Current key mapping (unverified):** Proposed correct option index 3 (D); target aptitude_problem_solving.

**Key rationale (unverified):** Weigh 3 against 3. If they balance, the heavy coin is among the other 2 (weigh them once); if not, the heavy side holds it among 3, and one more weighing of 1 against 1 finds it (or identifies the third). Two weighings always suffice.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output none.

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/27 — Problem-solving

**Question:** Rohit has twice as many ₹5 coins as ₹10 coins. The total value of his coins is ₹100. How many ₹5 coins does he have?

**Options:** A: 4 · B: 5 · C: 8 · D: 10

**Current key mapping (unverified):** Proposed correct option index 3 (D); target aptitude_problem_solving.

**Key rationale (unverified):** Let â‚¹10 coins = x, so â‚¹5 coins = 2x. Value: 10x + 5(2x) = 20x = 100, so x = 5 and the number of â‚¹5 coins is 10. (5 is the trap: that is the number of â‚¹10 coins.)

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output `/question-assets/aptitude/verbal/q04.svg` (file exists: true).

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/28 — Problem-solving

**Question:** A water lily doubles in size every day. It covers the whole pond on day 20. On which day was half the pond covered?

**Options:** A: Day 19 · B: Day 10 · C: Day 15 · D: Day 18

**Current key mapping (unverified):** Proposed correct option index 0 (A); target aptitude_problem_solving.

**Key rationale (unverified):** The plant doubles each day, so it covered half the pond exactly one day before covering all of it: day 19.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output none.

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/29 — Problem-solving

**Question:** A shop sells pens at ₹15 each with the offer 'buy 2, get 1 free'. How much do you pay for 6 pens?

**Options:** A: ₹30 · B: ₹45 · C: ₹75 · D: ₹60

**Current key mapping (unverified):** Proposed correct option index 3 (D); target aptitude_problem_solving.

**Key rationale (unverified):** For every 3 pens you pay for 2. For 6 pens you pay for 4: 4 x 15 = â‚¹60.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output `/question-assets/aptitude/logical/q02.svg` (file exists: true).

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

### skills/30 — Problem-solving

**Question:** A machine takes a number, adds 4 to it, and then multiplies the result by 3. The output is 33. What was the input?

**Options:** A: 5 · B: 11 · C: 7 · D: 9

**Current key mapping (unverified):** Proposed correct option index 2 (C); target aptitude_problem_solving.

**Key rationale (unverified):** Work backwards: 33 / 3 = 11, then 11 - 4 = 7. (11 is the trap: that is the value before multiplying.)

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Aptitude_Key

**Question art:** CSV reference none; helper output none.

**Review action:** Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.

## personality

Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/1 — Openness

**Question:** I enjoy exploring ideas that are different from what I already know.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_openness option values: [5,4,3,2,1].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/2 — Openness

**Question:** I often think of alternative ways to complete a task.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_openness option values: [5,4,3,2,1].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/3 — Openness

**Question:** I am curious about how things work, even when they are not part of my studies.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_openness option values: [5,4,3,2,1].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/4 — Openness

**Question:** I prefer to stick with activities I already know rather than try new ones.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_openness option values: [1,2,3,4,5].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/5 — Openness

**Question:** I like projects that allow me to experiment and be creative.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_openness option values: [5,4,3,2,1].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/6 — Openness

**Question:** I rarely take an interest in topics outside my usual subjects.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_openness option values: [1,2,3,4,5].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/7 — Conscientiousness

**Question:** I usually plan how I will complete an important task.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_conscientiousness option values: [5,4,3,2,1].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/8 — Conscientiousness

**Question:** I often give up on a task when it becomes difficult.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_conscientiousness option values: [1,2,3,4,5].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/9 — Conscientiousness

**Question:** I keep track of deadlines and responsibilities.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_conscientiousness option values: [5,4,3,2,1].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/10 — Conscientiousness

**Question:** I check my work before submitting it.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_conscientiousness option values: [5,4,3,2,1].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/11 — Conscientiousness

**Question:** I tend to leave my work until the last moment.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_conscientiousness option values: [1,2,3,4,5].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/12 — Conscientiousness

**Question:** I can stay focused even when there are distractions.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_conscientiousness option values: [5,4,3,2,1].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/13 — Extraversion

**Question:** I feel comfortable starting conversations with new people.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_extraversion option values: [5,4,3,2,1].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/14 — Extraversion

**Question:** I prefer to stay quiet during group discussions.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_extraversion option values: [1,2,3,4,5].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/15 — Extraversion

**Question:** I often express my ideas during discussions.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_extraversion option values: [5,4,3,2,1].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/16 — Extraversion

**Question:** I feel energised when working with others.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_extraversion option values: [5,4,3,2,1].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/17 — Extraversion

**Question:** I would rather work alone than take an active role in group events.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_extraversion option values: [1,2,3,4,5].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/18 — Extraversion

**Question:** I am comfortable speaking in front of a group.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_extraversion option values: [5,4,3,2,1].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/19 — Agreeableness

**Question:** I try to understand another person's point of view before responding.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_agreeableness option values: [5,4,3,2,1].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/20 — Agreeableness

**Question:** I am willing to help others even when the task is not my responsibility.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_agreeableness option values: [5,4,3,2,1].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/21 — Agreeableness

**Question:** When someone disagrees with me, I try hard to prove them wrong.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_agreeableness option values: [1,2,3,4,5].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/22 — Agreeableness

**Question:** I consider how my decisions may affect other people.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_agreeableness option values: [5,4,3,2,1].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/23 — Agreeableness

**Question:** I can work respectfully with people whose opinions differ from mine.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_agreeableness option values: [5,4,3,2,1].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/24 — Agreeableness

**Question:** I find it hard to be patient with people who work slowly.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_agreeableness option values: [1,2,3,4,5].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/25 — Emotional stability

**Question:** I can usually think clearly when a task becomes stressful.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_emotional_stability option values: [5,4,3,2,1].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/26 — Emotional stability

**Question:** I stay upset for a long time after making a mistake.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_emotional_stability option values: [1,2,3,4,5].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/27 — Emotional stability

**Question:** I can manage my frustration when things do not go as planned.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_emotional_stability option values: [5,4,3,2,1].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/28 — Emotional stability

**Question:** I feel overwhelmed when I have several things to do at the same time.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_emotional_stability option values: [1,2,3,4,5].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/29 — Emotional stability

**Question:** I can adjust my expectations when something unexpected happens.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_emotional_stability option values: [5,4,3,2,1].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

### personality/30 — Emotional stability

**Question:** I can continue working even when I feel uncertain about the outcome.

**Options:** A: Very much like me · B: Mostly like me · C: Sometimes like me · D: Not much like me · E: Not like me at all

**Current key mapping (unverified):** Proposed personality_emotional_stability option values: [5,4,3,2,1].

**Key rationale (unverified):** Responses use the workbook 1-5 scale; designated reverse-scored items recode as 6 minus response.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output none.

**Review action:** Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.

## adaptability

Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/1 — Change

**Question:** Your team has been preparing for a presentation, but the format changes the day before. What would you do?

**Options:** A: Review the new requirements and adjust the plan. · B: Ask the team to divide the changes into manageable tasks. · C: Try to keep the original plan as much as possible. · D: Wait for someone to explain exactly what to do.

**Current key mapping (unverified):** Proposed features ["adaptability_change"] with option contributions [{"optionIndex":0,"values":[1]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[0.3333333333333333]},{"optionIndex":3,"values":[0]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q02.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/2 — Change

**Question:** You arrive at a workshop and discover that the tools you expected are unavailable.

**Options:** A: Explore what can be completed with the available resources. · B: Find alternative tools and continue. · C: Ask others whether they have faced a similar situation. · D: Delay the task until the original tools are available.

**Current key mapping (unverified):** Proposed features ["adaptability_change"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[1]},{"optionIndex":2,"values":[0.3333333333333333]},{"optionIndex":3,"values":[0]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q01.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/3 — Change

**Question:** A subject you are studying introduces a new learning method.

**Options:** A: Ask for examples before using it. · B: Continue with your familiar method. · C: Try the method and see whether it helps. · D: Compare it with the method you already use.

**Current key mapping (unverified):** Proposed features ["adaptability_change"] with option contributions [{"optionIndex":0,"values":[0.3333333333333333]},{"optionIndex":1,"values":[0]},{"optionIndex":2,"values":[1]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q03.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/4 — Change

**Question:** Your schedule changes unexpectedly during a busy week.

**Options:** A: Ask for help managing the changes. · B: Try to complete everything in the original order. · C: Start with the easiest task to regain momentum. · D: Reorganise your tasks according to their importance.

**Current key mapping (unverified):** Proposed features ["adaptability_change"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[0]},{"optionIndex":2,"values":[0.3333333333333333]},{"optionIndex":3,"values":[1]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q05.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/5 — Change

**Question:** A group project has to be completed using a tool you have never used.

**Options:** A: Explore the tool and learn while working. · B: Find a tutorial and follow it. · C: Ask someone experienced to guide you. · D: Suggest using a tool the group already knows.

**Current key mapping (unverified):** Proposed features ["adaptability_change"] with option contributions [{"optionIndex":0,"values":[1]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[0.3333333333333333]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q06.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/6 — Change

**Question:** Your original approach to a task is not working.

**Options:** A: Break the task into smaller steps and reconsider. · B: Identify what is failing and try another approach. · C: Seek feedback before changing the approach. · D: Continue trying the same approach.

**Current key mapping (unverified):** Proposed features ["adaptability_change"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[1]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[0]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q11.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/7 — Learning agility

**Question:** You are asked to learn a new skill within a short time.

**Options:** A: Ask someone to demonstrate the skill. · B: Try it directly and learn from mistakes. · C: Identify the basics and practise them first. · D: Search for structured learning resources.

**Current key mapping (unverified):** Proposed features ["adaptability_learning_agility"] with option contributions [{"optionIndex":0,"values":[0.3333333333333333]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[1]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q10.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/8 — Learning agility

**Question:** You receive feedback that you need to improve a skill.

**Options:** A: Ask for examples of how to improve. · B: Practise until you become more confident. · C: Focus on other skills you already perform well. · D: Use the feedback to identify specific improvements.

**Current key mapping (unverified):** Proposed features ["adaptability_learning_agility"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[0.3333333333333333]},{"optionIndex":2,"values":[0]},{"optionIndex":3,"values":[1]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q15.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/9 — Learning agility

**Question:** You are assigned a task outside your usual area of knowledge.

**Options:** A: Research the task and begin with what you understand. · B: Find someone who can explain the unfamiliar parts. · C: Divide the task into smaller learning goals. · D: Request a different task that matches your strengths.

**Current key mapping (unverified):** Proposed features ["adaptability_learning_agility"] with option contributions [{"optionIndex":0,"values":[1]},{"optionIndex":1,"values":[0.3333333333333333]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[0]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q08.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/10 — Learning agility

**Question:** You have learned something new in class. How would you approach applying it?

**Options:** A: Review it until you feel confident. · B: Try using it in a real problem. · C: Solve practice questions first. · D: Explain the concept to someone else.

**Current key mapping (unverified):** Proposed features ["adaptability_learning_agility"] with option contributions [{"optionIndex":0,"values":[0.3333333333333333]},{"optionIndex":1,"values":[1]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q13.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/11 — Learning agility

**Question:** A learning resource you normally use is unavailable.

**Options:** A: Use what you already know. · B: Try a different way of learning the topic. · C: Find another resource and compare it. · D: Ask a teacher or peer for guidance.

**Current key mapping (unverified):** Proposed features ["adaptability_learning_agility"] with option contributions [{"optionIndex":0,"values":[0.3333333333333333]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[1]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q16.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/12 — Learning agility

**Question:** You have an opportunity to learn a skill that may not be useful immediately.

**Options:** A: Learn the basics before deciding. · B: Focus on skills needed for your current goals. · C: Ask others whether it is worth learning. · D: Explore it because it may be useful in the future.

**Current key mapping (unverified):** Proposed features ["adaptability_learning_agility"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[0.3333333333333333]},{"optionIndex":2,"values":[0.3333333333333333]},{"optionIndex":3,"values":[1]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q21.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/13 — Resilience

**Question:** You perform poorly in an important test. What would you most likely do next?

**Options:** A: Review mistakes and identify what to improve. · B: Change your preparation method. · C: Ask someone to help you understand your mistakes. · D: Take a break before preparing again.

**Current key mapping (unverified):** Proposed features ["adaptability_resilience"] with option contributions [{"optionIndex":0,"values":[1]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[0.3333333333333333]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q20.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/14 — Resilience

**Question:** A project you have worked on for weeks is rejected.

**Options:** A: Take some time before deciding what to do next. · B: Review the feedback and revise the project. · C: Find out why it was rejected. · D: Try a different project direction.

**Current key mapping (unverified):** Proposed features ["adaptability_resilience"] with option contributions [{"optionIndex":0,"values":[0.3333333333333333]},{"optionIndex":1,"values":[1]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q26.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/15 — Resilience

**Question:** You repeatedly face difficulty solving a problem.

**Options:** A: Discuss it with someone. · B: Return to it after a break. · C: Break it into smaller parts. · D: Try another method.

**Current key mapping (unverified):** Proposed features ["adaptability_resilience"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[0.3333333333333333]},{"optionIndex":2,"values":[1]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q07.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/16 — Resilience

**Question:** You have made a mistake that affects your team's work.

**Options:** A: Explain what happened and discuss solutions. · B: Focus on preventing the same mistake in future. · C: Ask for help fixing the issue. · D: Acknowledge it and help correct the problem.

**Current key mapping (unverified):** Proposed features ["adaptability_resilience"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[0.3333333333333333]},{"optionIndex":3,"values":[1]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q18.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/17 — Resilience

**Question:** You have several difficult tasks and feel that progress is slow.

**Options:** A: Prioritise and complete one task at a time. · B: Ask for support where needed. · C: Adjust your plan to make it manageable. · D: Start with a task that helps you regain momentum.

**Current key mapping (unverified):** Proposed features ["adaptability_resilience"] with option contributions [{"optionIndex":0,"values":[1]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[0.3333333333333333]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q25.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/18 — Resilience

**Question:** You receive a disappointing result in something you care about.

**Options:** A: Reconsider the goal and my next steps. · B: Identify what I can learn from it. · C: Try again with a different strategy. · D: Seek advice from someone experienced.

**Current key mapping (unverified):** Proposed features ["adaptability_resilience"] with option contributions [{"optionIndex":0,"values":[0.3333333333333333]},{"optionIndex":1,"values":[1]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q01.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/19 — Uncertainty

**Question:** You are given a task but the instructions are incomplete.

**Options:** A: Make reasonable assumptions and proceed. · B: Discuss possible interpretations with the team. · C: Identify what is clear and begin. · D: Ask questions to clarify the important details.

**Current key mapping (unverified):** Proposed features ["adaptability_uncertainty"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[0.3333333333333333]},{"optionIndex":2,"values":[1]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q12.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/20 — Uncertainty

**Question:** You have two possible approaches to a project, but neither is guaranteed to work.

**Options:** A: Ask for feedback before deciding. · B: Choose one and adjust along the way. · C: Compare their advantages and risks. · D: Test the simpler approach first.

**Current key mapping (unverified):** Proposed features ["adaptability_uncertainty"] with option contributions [{"optionIndex":0,"values":[0.3333333333333333]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[1]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q23.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/21 — Uncertainty

**Question:** Your group disagrees about how to solve a problem.

**Options:** A: Try a small test to determine which works. · B: Find a compromise between the approaches. · C: Let the group choose and support the decision. · D: Compare the evidence supporting each approach.

**Current key mapping (unverified):** Proposed features ["adaptability_uncertainty"] with option contributions [{"optionIndex":0,"values":[1]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[0.3333333333333333]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q30.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/22 — Uncertainty

**Question:** You need to make a decision with limited information.

**Options:** A: Make a decision and review it as new information arrives. · B: Identify what information is most important. · C: Consider the risks of each option. · D: Seek advice from someone knowledgeable.

**Current key mapping (unverified):** Proposed features ["adaptability_uncertainty"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[1]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[0.3333333333333333]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q17.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/23 — Uncertainty

**Question:** A task has no clear instructions for success.

**Options:** A: Create a basic plan and adjust it. · B: Explore examples of similar tasks. · C: Define what a successful outcome could look like. · D: Ask the person assigning the task for clarification.

**Current key mapping (unverified):** Proposed features ["adaptability_uncertainty"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[0.3333333333333333]},{"optionIndex":2,"values":[1]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q06.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/24 — Uncertainty

**Question:** You discover that an assumption you made earlier was incorrect.

**Options:** A: Review what else may be affected. · B: Discuss the implications with the team. · C: Correct the mistake and continue. · D: Update my approach using the new information.

**Current key mapping (unverified):** Proposed features ["adaptability_uncertainty"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[0.3333333333333333]},{"optionIndex":3,"values":[1]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q11.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/25 — Initiative

**Question:** You notice a process that wastes time in your school or club.

**Options:** A: Suggest a practical improvement. · B: Study the process before suggesting changes. · C: Ask others whether they have noticed the same issue. · D: Try a small improvement if permitted.

**Current key mapping (unverified):** Proposed features ["adaptability_initiative"] with option contributions [{"optionIndex":0,"values":[1]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[0.3333333333333333]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q04.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/26 — Initiative

**Question:** You are waiting for instructions, but a task needs attention.

**Options:** A: Wait until instructions are provided. · B: Identify what I can safely complete on my own. · C: Ask for clarification about what needs to be done. · D: Prepare the materials needed for the task.

**Current key mapping (unverified):** Proposed features ["adaptability_initiative"] with option contributions [{"optionIndex":0,"values":[0]},{"optionIndex":1,"values":[1]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q28.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/27 — Initiative

**Question:** A new opportunity arises that you have never tried before.

**Options:** A: Ask someone experienced about the opportunity. · B: Consider whether it fits my current priorities. · C: Explore it and decide whether I can participate. · D: Find out what skills it requires.

**Current key mapping (unverified):** Proposed features ["adaptability_initiative"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[0.3333333333333333]},{"optionIndex":2,"values":[1]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q03.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/28 — Initiative

**Question:** Your team is falling behind schedule.

**Options:** A: Reorganise the team's priorities. · B: Discuss what is causing the delay. · C: Seek help or additional resources. · D: Identify the tasks that can be completed quickly.

**Current key mapping (unverified):** Proposed features ["adaptability_initiative"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[0.3333333333333333]},{"optionIndex":3,"values":[1]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q22.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/29 — Initiative

**Question:** A new problem appears while you are completing a task.

**Options:** A: Assess how serious it is and adjust the plan. · B: Solve the new problem before continuing. · C: Ask for guidance if it affects the task. · D: Continue the original task and address the issue later if possible.

**Current key mapping (unverified):** Proposed features ["adaptability_initiative"] with option contributions [{"optionIndex":0,"values":[1]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[0.3333333333333333]},{"optionIndex":3,"values":[0.3333333333333333]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q27.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### adaptability/30 — Initiative

**Question:** You have completed a project and are asked what could be improved next time.

**Options:** A: Consider what worked well and retain it. · B: Identify lessons from the process. · C: Collect feedback from others. · D: Suggest improvements based on what went wrong.

**Current key mapping (unverified):** Proposed features ["adaptability_initiative"] with option contributions [{"optionIndex":0,"values":[0.3333333333333333]},{"optionIndex":1,"values":[1]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/adaptability/q08.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

## soft-skills

Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/1 — Communication

**Question:** You have an idea during a group discussion, but others are speaking. What would you do?

**Options:** A: Write down my idea and share it later. · B: Discuss it with one group member first. · C: Wait for an appropriate moment and explain my idea. · D: Ask if I can share a suggestion.

**Current key mapping (unverified):** Proposed features ["soft_communication"] with option contributions [{"optionIndex":0,"values":[0.3333333333333333]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[1]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q01.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/2 — Communication

**Question:** A classmate misunderstands the instructions you gave.

**Options:** A: Show an example. · B: Ask another person to help explain. · C: Explain the instructions differently. · D: Ask what part was unclear.

**Current key mapping (unverified):** Proposed features ["soft_communication"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[0.3333333333333333]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[1]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q06.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/3 — Communication

**Question:** You need to present a topic you know well to an unfamiliar audience.

**Options:** A: Organise the key points and explain them clearly. · B: Prepare examples to make the topic easier to understand. · C: Practise the presentation beforehand. · D: Use visuals to support the explanation.

**Current key mapping (unverified):** Proposed features ["soft_communication"] with option contributions [{"optionIndex":0,"values":[1]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[0.3333333333333333]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q02.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/4 — Communication

**Question:** A teammate gives you an idea that you do not understand.

**Options:** A: Compare it with other ideas. · B: Ask questions to understand it better. · C: Ask them to explain it using an example. · D: Discuss how the idea could be applied.

**Current key mapping (unverified):** Proposed features ["soft_communication"] with option contributions [{"optionIndex":0,"values":[0.3333333333333333]},{"optionIndex":1,"values":[1]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[0.3333333333333333]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q07.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/5 — Communication

**Question:** You need to give feedback to someone whose work needs improvement.

**Options:** A: Explain what needs improvement respectfully. · B: Point out specific examples. · C: Suggest ways to improve. · D: Ask whether they would like feedback first.

**Current key mapping (unverified):** Proposed features ["soft_communication"] with option contributions [{"optionIndex":0,"values":[0.3333333333333333]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[1]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q05.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/6 — Communication

**Question:** During a discussion, someone presents information you believe is incorrect.

**Options:** A: Ask questions to understand their reasoning. · B: Check the information before responding. · C: Discuss the disagreement calmly. · D: Explain my concern using evidence.

**Current key mapping (unverified):** Proposed features ["soft_communication"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[0.3333333333333333]},{"optionIndex":3,"values":[1]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q04.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/7 — Teamwork

**Question:** Your group has members with different strengths. How would you approach the project?

**Options:** A: Divide tasks according to each person's strengths. · B: Discuss roles before beginning. · C: Ensure everyone has a chance to contribute. · D: Take responsibility for a task that the group needs.

**Current key mapping (unverified):** Proposed features ["soft_teamwork"] with option contributions [{"optionIndex":0,"values":[1]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[0.3333333333333333]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q09.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/8 — Teamwork

**Question:** A team member is struggling to complete their part.

**Options:** A: Inform the team early so the deadline can be managed. · B: Ask what is preventing them from completing it. · C: Offer help where possible. · D: Discuss how the team can adjust the work.

**Current key mapping (unverified):** Proposed features ["soft_teamwork"] with option contributions [{"optionIndex":0,"values":[0.3333333333333333]},{"optionIndex":1,"values":[1]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q10.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/9 — Teamwork

**Question:** Two members of your team disagree strongly.

**Options:** A: Encourage them to explain their viewpoints. · B: Focus the discussion on the project goals. · C: Help identify common ground. · D: Suggest testing both approaches if possible.

**Current key mapping (unverified):** Proposed features ["soft_teamwork"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[1]},{"optionIndex":3,"values":[0.3333333333333333]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q11.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/10 — Teamwork

**Question:** Your team receives praise, but you contributed only to one part.

**Options:** A: Focus on the next task. · B: Acknowledge the team's contributions. · C: Explain my contribution honestly. · D: Recognise the members who helped.

**Current key mapping (unverified):** Proposed features ["soft_teamwork"] with option contributions [{"optionIndex":0,"values":[0.3333333333333333]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[1]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q14.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/11 — Teamwork

**Question:** Your group is completing a project, and one person is dominating all the decisions.

**Options:** A: Encourage quieter members to contribute. · B: Suggest that everyone share their ideas. · C: Discuss how the team can distribute responsibility. · D: Share my own perspective respectfully.

**Current key mapping (unverified):** Proposed features ["soft_teamwork"] with option contributions [{"optionIndex":0,"values":[1]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[0.3333333333333333]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q16.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/12 — Teamwork

**Question:** You are assigned to a team with people you do not know.

**Options:** A: Introduce myself and begin discussing the task. · B: Ask everyone about their strengths and interests. · C: Focus on my assigned task first. · D: Suggest a plan for the team.

**Current key mapping (unverified):** Proposed features ["soft_teamwork"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[1]},{"optionIndex":2,"values":[0.3333333333333333]},{"optionIndex":3,"values":[0.3333333333333333]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q15.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/13 — Decision-making

**Question:** You have two tasks due on the same day.

**Options:** A: Begin with the task that is most difficult. · B: Create a schedule for both tasks. · C: Prioritise them according to urgency and importance. · D: Estimate how much time each will require.

**Current key mapping (unverified):** Proposed features ["soft_decision_making"] with option contributions [{"optionIndex":0,"values":[0.3333333333333333]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[1]},{"optionIndex":3,"values":[0.3333333333333333]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q20.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/14 — Decision-making

**Question:** A group must choose between two project ideas.

**Options:** A: Discuss the advantages and disadvantages. · B: Choose the idea that can be completed realistically. · C: Test a small part of both ideas. · D: Compare the ideas against the project requirements.

**Current key mapping (unverified):** Proposed features ["soft_decision_making"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[0.3333333333333333]},{"optionIndex":3,"values":[1]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q19.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/15 — Decision-making

**Question:** You are responsible for organising an event with a limited budget.

**Options:** A: Create a budget and monitor it. · B: Discuss alternatives with the team. · C: Identify essential expenses first. · D: Compare available options.

**Current key mapping (unverified):** Proposed features ["soft_decision_making"] with option contributions [{"optionIndex":0,"values":[1]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[0.3333333333333333]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q24.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/16 — Decision-making

**Question:** You need to decide whether to accept an additional responsibility.

**Options:** A: Accept only after planning how to manage it. · B: Check whether I can complete it alongside existing tasks. · C: Consider its importance and deadline. · D: Ask for clarification about the expectations.

**Current key mapping (unverified):** Proposed features ["soft_decision_making"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[1]},{"optionIndex":2,"values":[0.3333333333333333]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q12.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/17 — Decision-making

**Question:** A decision you made causes an unexpected problem.

**Options:** A: Review the decision and adjust. · B: Seek help if the issue is beyond my control. · C: Identify the cause and correct the problem. · D: Inform the people affected.

**Current key mapping (unverified):** Proposed features ["soft_decision_making"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[0.3333333333333333]},{"optionIndex":2,"values":[1]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q25.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/18 — Decision-making

**Question:** You must choose between a quick solution and a more reliable solution that takes longer.

**Options:** A: Choose based on the task's requirements. · B: Discuss the risks with others. · C: Test whether the quick solution is reliable enough. · D: Consider the consequences of both.

**Current key mapping (unverified):** Proposed features ["soft_decision_making"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[0.3333333333333333]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[1]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q29.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/19 — Responsibility

**Question:** You are assigned a task with a deadline next week.

**Options:** A: Plan when I will complete each part. · B: Begin early and monitor progress. · C: Identify what resources I need. · D: Set reminders for the deadline.

**Current key mapping (unverified):** Proposed features ["soft_responsibility"] with option contributions [{"optionIndex":0,"values":[1]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[0.3333333333333333]},{"optionIndex":3,"values":[0.3333333333333333]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q21.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/20 — Responsibility

**Question:** You realise you may not complete a task on time.

**Options:** A: Focus on completing the most important parts. · B: Inform the relevant person early. · C: Identify what remains and estimate the time needed. · D: Ask whether priorities or deadlines can be adjusted.

**Current key mapping (unverified):** Proposed features ["soft_responsibility"] with option contributions [{"optionIndex":0,"values":[0.3333333333333333]},{"optionIndex":1,"values":[1]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q30.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/21 — Responsibility

**Question:** You are responsible for a shared resource used by your team.

**Options:** A: Organise it so the team can use it efficiently. · B: Ensure it is returned in good condition. · C: Track its use and availability. · D: Inform others if there is a problem.

**Current key mapping (unverified):** Proposed features ["soft_responsibility"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[1]},{"optionIndex":3,"values":[0.3333333333333333]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q03.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/22 — Responsibility

**Question:** You have completed your assigned work before the team deadline.

**Options:** A: Prepare for the next task. · B: Review whether anything is missing. · C: Check my work for errors. · D: Ask whether the team needs help.

**Current key mapping (unverified):** Proposed features ["soft_responsibility"] with option contributions [{"optionIndex":0,"values":[0.3333333333333333]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[1]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q17.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/23 — Responsibility

**Question:** You receive instructions for a task that you are not sure you understand.

**Options:** A: Clarify the instructions before proceeding. · B: Review the instructions carefully. · C: Ask for an example of the expected result. · D: Identify what I understand and clarify the rest.

**Current key mapping (unverified):** Proposed features ["soft_responsibility"] with option contributions [{"optionIndex":0,"values":[1]},{"optionIndex":1,"values":[0.3333333333333333]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q05.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/24 — Responsibility

**Question:** You are handling several responsibilities at once.

**Options:** A: Monitor my progress regularly. · B: Adjust my plan if priorities change. · C: Create a priority list. · D: Schedule time for each responsibility.

**Current key mapping (unverified):** Proposed features ["soft_responsibility"] with option contributions [{"optionIndex":0,"values":[0.3333333333333333]},{"optionIndex":1,"values":[1]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q26.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/25 — Leadership

**Question:** Your group needs someone to coordinate its activities.

**Options:** A: Take responsibility for a specific part of the coordination. · B: Volunteer if I can manage the responsibility. · C: Suggest a plan for distributing the tasks. · D: Help the group identify someone suitable.

**Current key mapping (unverified):** Proposed features ["soft_leadership"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[1]},{"optionIndex":3,"values":[0.3333333333333333]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q22.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/26 — Leadership

**Question:** A new team member is unsure how to contribute.

**Options:** A: Explain the team's goals and tasks. · B: Help them identify a suitable role. · C: Encourage them to share their ideas. · D: Offer to work with them on the first task.

**Current key mapping (unverified):** Proposed features ["soft_leadership"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[0.3333333333333333]},{"optionIndex":3,"values":[1]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q01.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/27 — Leadership

**Question:** A group is losing motivation during a difficult project.

**Options:** A: Break the remaining work into manageable steps. · B: Encourage the team to discuss solutions. · C: Remind the group of the progress already made. · D: Identify what is making the project difficult.

**Current key mapping (unverified):** Proposed features ["soft_leadership"] with option contributions [{"optionIndex":0,"values":[1]},{"optionIndex":1,"values":[0.3333333333333333]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q08.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/28 — Leadership

**Question:** Someone disagrees with your decision as a team leader.

**Options:** A: Explain the reasons behind my decision. · B: Review whether the decision should be changed. · C: Discuss the alternatives with the team. · D: Listen to their concerns.

**Current key mapping (unverified):** Proposed features ["soft_leadership"] with option contributions [{"optionIndex":0,"values":[0.3333333333333333]},{"optionIndex":1,"values":[1]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q27.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/29 — Leadership

**Question:** You notice that a team member is not being included in discussions.

**Options:** A: Ensure the discussion gives everyone a chance to speak. · B: Encourage the group to consider different perspectives. · C: Invite them to share their ideas. · D: Ask them privately whether they would like to contribute.

**Current key mapping (unverified):** Proposed features ["soft_leadership"] with option contributions [{"optionIndex":0,"values":[0.6666666666666666]},{"optionIndex":1,"values":[0.3333333333333333]},{"optionIndex":2,"values":[1]},{"optionIndex":3,"values":[0.6666666666666666]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q13.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

### soft-skills/30 — Leadership

**Question:** You are leading a small project and the outcome is not as expected.

**Options:** A: Identify what the team can learn for future projects. · B: Review the project and identify improvements. · C: Discuss the outcome honestly with the team. · D: Take responsibility for the decisions I made.

**Current key mapping (unverified):** Proposed features ["soft_leadership"] with option contributions [{"optionIndex":0,"values":[0.3333333333333333]},{"optionIndex":1,"values":[0.6666666666666666]},{"optionIndex":2,"values":[0.6666666666666666]},{"optionIndex":3,"values":[1]}].

**Key rationale (unverified):** Option scores use the workbook 0-3 scale and are normalized with the dimension floor and ceiling across valid responses.

**Evidence references:** TalentTrack_V2_Question_Bank_150.xlsx#Option_Mapping

**Question art:** CSV reference none; helper output `/question-assets/soft-skills/q02.svg` (file exists: true).

**Review action:** Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.

## Decisions required before a legitimate approval

1. A qualified psychometric reviewer must review the construct definitions, item-to-feature assignments, response process, missing-data policy, and scoring directions. For interest, adaptability, and soft skills, review every option-level contribution; category labels alone do not validate options.
2. A subject-matter reviewer must independently solve every aptitude item against the exact item version, inspect required diagrams, check distractors/ambiguity, and document evidence. Do not infer an answer solely from this key’s rationale.
3. A personality-instrument owner/reviewer must verify item direction and reverse scoring from the instrument source; do not invent reverse coding.
4. The key must point to durable, versioned evidence artifacts that actually exist. Record actual reviewer role, review date, and evidence references only after the work is completed.
5. Career-mapping reviewers must separately substantiate each profile’s Holland code, aptitude/supporting drivers, 60 occupational routes, and education/eligibility claims. The current profiles are explicitly provisional; scoring-key approval alone cannot validate career recommendations.
6. Run independent psychometric validation (reliability, construct/criterion validity, fairness/bias, and local norms as appropriate) before interpreting scores as validated measures. Do not describe match percentages as success probabilities.

The validator requires an approved key plus review metadata (`reviewerRole`, parseable `reviewedAt`, and non-empty `evidenceRefs`), complete feature coverage, and zero blocked items. Its schema checks those fields structurally; it cannot establish that the reviewer is qualified or that cited evidence supports a mapping.

## Human approval handoff

After the independent reviews are completed outside this code change, the authorized reviewer/owner should update the key in a separately approved change, use truthful review metadata and evidence references, run the complete scoring and recommendation tests, and submit that change through the project’s normal review process. This audit deliberately leaves the key status and review metadata unchanged.

