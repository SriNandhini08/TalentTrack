import { ASSESSMENT_FEATURE_ORDER, AssessmentFeature, AssessmentResult, CareerMatch } from '../types';
import {
  buildRiasecReportData,
  getCanonicalCareerRecommendations,
  getCareerLearningRoadmap,
  getCareerSkillGapData,
} from './reportData';
import type { RiasecReportData } from './reportData';
import {
  getBeginnerLearningSteps,
  getCareerStarterCardForCareer,
  splitCareerStarterList,
} from './careerStarterCards';

const ASSESSMENT_SCORE_GROUPS = [
  { prefix: 'interest_', title: 'Interest insights' },
  { prefix: 'aptitude_', title: 'Aptitude results' },
  { prefix: 'personality_', title: 'Personality insights' },
  { prefix: 'adaptability_', title: 'Adaptability results' },
  { prefix: 'soft_', title: 'Other assessment results' },
] as const;

function getAssessmentFeatureLabel(feature: AssessmentFeature): string {
  return feature
    .replace(/^(interest|aptitude|personality|adaptability|soft)_/, '')
    .replaceAll('_', ' ')
    .replace(/\b\w/g, character => character.toUpperCase());
}

export function getStudentReportFilename(studentRef?: string): string {
  const identifier = (studentRef || 'Student')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'Student';
  return `TalentTrack_Career_Report_${identifier}.pdf`;
}

function normalizePdfText(text: string): string {
  return text
    .replace(/[–—]/g, '-')
    .replace(/→/g, '->')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function drawRiasecBars(
  pdf: import('jspdf').jsPDF,
  reportData: RiasecReportData,
  top: number,
): number {
  const labelX = 17;
  const barX = 67;
  const barWidth = 105;
  const valueX = barX + barWidth + 5;
  const rowHeight = 8;
  const firstRowY = top + 8;

  pdf.setDrawColor(227, 217, 196);
  pdf.setLineWidth(0.25);
  [0, 25, 50, 75, 100].forEach(tick => {
    const x = barX + barWidth * tick / 100;
    pdf.line(x, firstRowY - 5, x, firstRowY + rowHeight * 5 + 2);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7);
    pdf.setTextColor(75, 75, 75);
    pdf.text(String(tick), x, firstRowY + rowHeight * 6, { align: 'center' });
  });

  reportData.dimensions.forEach((item, index) => {
    const dimension = item.dimension;
    const y = firstRowY + rowHeight * index;
    const value = item.normalizedScore;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(20, 20, 20);
    pdf.text(`${dimension[0]} - ${dimension}`, labelX, y);
    pdf.setFillColor(244, 241, 233);
    pdf.rect(barX, y - 3, barWidth, 3.5, 'F');
    if (value !== null) {
      pdf.setFillColor(230, 179, 37);
      pdf.rect(barX, y - 3, barWidth * value / 100, 3.5, 'F');
    }
    pdf.setTextColor(42, 42, 42);
    pdf.text(value === null ? 'Unavailable' : String(value), valueX, y);
  });

  return firstRowY + rowHeight * 6 + 8;
}

export async function buildStudentReportPdf(studentName: string, result: AssessmentResult) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 17;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  const startPage = () => {
    pdf.addPage();
    y = margin;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    pdf.setTextColor(196, 146, 18);
    pdf.text('TalentTrack - Career Exploration Report', margin, y);
    y += 9;
  };
  const ensureSpace = (height: number) => {
    if (y + height > pageHeight - margin) startPage();
  };
  const addText = (
    text: string,
    options: { size?: number; bold?: boolean; color?: [number, number, number]; indent?: number } = {},
  ) => {
    const safeText = normalizePdfText(text);
    if (!safeText.trim()) return;
    const size = options.size ?? 10;
    const lineHeight = size * 0.46 + 1;
    const x = margin + (options.indent ?? 0);
    const lines = pdf.splitTextToSize(safeText, contentWidth - (options.indent ?? 0)) as string[];
    for (const line of lines) {
      if (y + lineHeight > pageHeight - margin) startPage();
      pdf.setFont('helvetica', options.bold ? 'bold' : 'normal');
      pdf.setFontSize(size);
      pdf.setTextColor(...(options.color ?? [51, 65, 85]));
      pdf.text(line, x, y);
      y += lineHeight;
    }
    y += 1;
  };
  const addHeading = (text: string, level: 'section' | 'subsection' = 'section') => {
    ensureSpace(level === 'section' ? 12 : 8);
    y += level === 'section' ? 3 : 1;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(level === 'section' ? 14 : 10);
    pdf.setTextColor(level === 'section' ? 20 : 196, level === 'section' ? 20 : 146, level === 'section' ? 20 : 18);
    pdf.text(normalizePdfText(text), margin, y);
    y += level === 'section' ? 7 : 5;
  };
  const addList = (items: readonly string[]) => {
    items.forEach(item => addText(`- ${item}`, { indent: 2 }));
  };
  const addNumberedList = (items: readonly string[]) => {
    items.forEach((item, index) => addText(`${index + 1}. ${item}`, { indent: 2 }));
  };
  const addCareer = (career: CareerMatch) => {
    ensureSpace(32);
    addHeading(`${String(career.rank).padStart(2, '0')}  ${career.name}  -  ${career.match}%`);
    addText(career.clusterName, { size: 9, bold: true, color: [71, 85, 105] });
    addText(career.description);

    if (career.typicalResponsibilities.length > 0) {
      addHeading('What this work can involve', 'subsection');
      addList(career.typicalResponsibilities);
    }
    if (career.professionalSkillsToExplore.length > 0) {
      addHeading('Skills to explore', 'subsection');
      addList(career.professionalSkillsToExplore);
    }
    if (career.educationRouteFromSource || career.postClass12Route || career.entranceQualifications.length > 0) {
      addHeading('Education and entry information', 'subsection');
      addText(career.educationRouteFromSource);
      addText(career.postClass12Route);
      addList(career.entranceQualifications);
      addText('Confirm current requirements with official institutions.', { size: 8, color: [100, 116, 139] });
    }
    if (career.relatedRoles.length > 0) {
      addHeading('Related roles', 'subsection');
      addList(career.relatedRoles);
    }

    const starterCard = getCareerStarterCardForCareer(career);
    if (starterCard) {
      addHeading('Career starter card', 'subsection');
      addText(`Stream / route: ${starterCard.streamRoute || 'Information not available'}`);
      addHeading('What this career is', 'subsection');
      addText(starterCard.whatIsThisCareer || 'Information not available');
      addHeading('Your first step', 'subsection');
      addText(starterCard.firstStep || 'Information not available');
      addHeading('Beginner learning path', 'subsection');
      const learningSteps = getBeginnerLearningSteps(starterCard.beginnerLearningPath);
      addNumberedList(learningSteps.length > 0 ? learningSteps : ['Information not available']);
      addHeading('Free tools for beginners', 'subsection');
      const freeTools = splitCareerStarterList(starterCard.freeTools, 'semicolons');
      addList(freeTools.length > 0 ? freeTools : ['Information not available']);
      addHeading('Suggested UG Colleges', 'subsection');
      const ugColleges = splitCareerStarterList(starterCard.suggestedUgColleges);
      addList(ugColleges.length > 0 ? ugColleges : ['Information not available']);
      addHeading('Universities to Explore for PG', 'subsection');
      const pgUniversities = splitCareerStarterList(starterCard.pgUniversitiesAbroad);
      addList(pgUniversities.length > 0 ? pgUniversities : ['Information not available']);
      addText('These are suggested options, not an official ranking. Admissions, eligibility, licensing requirements, university details and free-tool availability can change; confirm them on official sources.', {
        size: 8,
        color: [90, 90, 90],
      });
      if (starterCard.goodToKnow) {
        addHeading('Good to know', 'subsection');
        addText(starterCard.goodToKnow);
      }
    }

    const skillGap = getCareerSkillGapData(career);
    if (skillGap.currentStrengths.length > 0 || skillGap.developmentAreas.length > 0) {
      addHeading('Skill-gap summary', 'subsection');
      if (skillGap.currentStrengths.length > 0) {
        addText(`Current mapped strengths: ${skillGap.currentStrengths.map(item => `${item.dimension} (${item.score}/100)`).join(', ')}.`);
      }
      if (skillGap.developmentAreas.length > 0) {
        addList(skillGap.developmentAreas.map(item =>
          `${item.dimension} (${item.score}/100): ${item.developmentAction}`,
        ));
      }
      addText(`Overall development priority: ${career.gapAnalysis.priority}.`, { size: 8, color: [100, 116, 139] });
    }

    const roadmap = getCareerLearningRoadmap(career);
    addHeading(roadmap.title, 'subsection');
    roadmap.stages.forEach(stage => {
      addText(stage.title, { size: 9, bold: true });
      addList(stage.activities);
    });
    if (roadmap.resource) {
      addText(`${roadmap.resource.label}: ${roadmap.resource.url}`, { size: 8, color: [196, 146, 18] });
    } else {
      addText('Suggested learning steps based on the career information in this assessment.', { size: 8, color: [100, 116, 139] });
    }
  };

  pdf.setFillColor(248, 231, 176);
  pdf.rect(0, 0, pageWidth, 51, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.setTextColor(196, 146, 18);
  pdf.text('TALENTTRACK', margin, 18);
  pdf.setFontSize(21);
  pdf.setTextColor(15, 23, 42);
  pdf.text('Career Exploration Report', margin, 31);
  y = 60;
  addText(studentName, { size: 12, bold: true, color: [15, 23, 42] });
  if (result.studentRef) addText(`Student ID: ${result.studentRef}`, { size: 8, color: [71, 85, 105] });
  if (result.responseSetId) addText(`Assessment reference: ${result.responseSetId}`, { size: 8, color: [71, 85, 105] });

  addHeading('Assessment summary');
  addText('Assessment status: Complete');

  addHeading('Interest profile (RIASEC)');
  const reportData = buildRiasecReportData(result);
  if (reportData) {
    y = drawRiasecBars(pdf, reportData, y);
    addText(`Holland code: ${reportData.hollandCode || 'Unavailable'}`, { bold: true });
    addText(reportData.profileSummary);
    addText(`Response completeness: ${reportData.responseComplete ? 'Complete' : 'Incomplete or unavailable'} (${reportData.answeredCount ?? 'unavailable'}/30 valid, ${reportData.invalidCount ?? 'unavailable'} invalid, ${reportData.unansweredCount ?? 'unavailable'} unanswered).`);
    addText(`Score profile: ${reportData.scoresComplete ? 'Complete' : 'Incomplete or unavailable'}.`);
    addText('Interest indicators, not predictions of ability or career success.', { size: 8, color: [100, 116, 139] });
  }

  addHeading('Assessment insights');
  ASSESSMENT_SCORE_GROUPS.forEach(group => {
    addHeading(group.title, 'subsection');
    const features = ASSESSMENT_FEATURE_ORDER.filter(feature => feature.startsWith(group.prefix));
    features.forEach(feature => {
      const score = result.featureScores?.[feature]?.score;
      const displayScore = typeof score === 'number' && Number.isFinite(score)
        ? `${score.toFixed(1)} / 100`
        : 'Unavailable';
      addText(`${getAssessmentFeatureLabel(feature)}: ${displayScore}`, { size: 9 });
    });
  });

  const careers = [...getCanonicalCareerRecommendations(result)]
    .sort((left, right) => left.rank - right.rank)
    .slice(0, 5);
  addHeading(`Career recommendations (${careers.length} available)`);
  if (result.careerRecommendationStatus) {
    addText(`Career mapping status: ${result.careerRecommendationStatus.replaceAll('_', ' ')}.`);
  }
  if (typeof result.eligibleCareerCount === 'number') {
    addText(`Eligible career profiles: ${result.eligibleCareerCount}.`);
  }
  if (result.careerRecommendationMessage) addText(result.careerRecommendationMessage);
  if (careers.length === 0) {
    addText('No career recommendations are available for this assessment.');
  } else {
    careers.forEach(addCareer);
  }

  addHeading('About these results');
  addText('Career suggestions are options to explore, not compulsory choices or guarantees of eligibility or success.');
  addText('Check current subject, course and entry requirements with official institutions and discuss your options with a trusted adult or counsellor.');

  const totalPages = pdf.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    pdf.setPage(page);
    pdf.setDrawColor(227, 217, 196);
    pdf.setLineWidth(0.25);
    pdf.line(margin, pageHeight - 14, pageWidth - margin, pageHeight - 14);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text(`TalentTrack Career Exploration Report - Page ${page} of ${totalPages}`, pageWidth / 2, pageHeight - 9, {
      align: 'center',
    });
  }

  pdf.setProperties({ title: 'TalentTrack Career Exploration Report', subject: 'Student assessment report' });
  return pdf;
}

export async function downloadStudentReportPdf(studentName: string, result: AssessmentResult): Promise<void> {
  const pdf = await buildStudentReportPdf(studentName, result);
  const blob = pdf.output('blob');
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = getStudentReportFilename(result.studentRef);
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
