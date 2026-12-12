import { useState } from 'react';
import { Download } from 'lucide-react';
import { AssessmentResult } from '../types';
import { downloadStudentReportPdf, getStudentReportFilename } from '../lib/studentReportPdf';
import { apiService } from '../services/apiService';

interface DownloadReportButtonProps {
  studentName: string;
  result: AssessmentResult;
  persisted?: boolean;
}

export default function DownloadReportButton({ studentName, result, persisted = false }: DownloadReportButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const download = async () => {
    setLoading(true);
    setError('');
    try {
      if (!persisted) {
        await downloadStudentReportPdf(studentName, result);
        return;
      }
      if (!result.responseSetId) throw new Error('The saved assessment report ID is unavailable.');
      const blob = await apiService.downloadAssessmentReport(result.responseSetId);
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = getStudentReportFilename(result.studentRef);
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch (cause) {
      console.error('Failed to generate student report PDF:', cause);
      setError('The PDF could not be downloaded. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <button
        type="button"
        onClick={download}
        disabled={loading}
        className="inline-flex items-center gap-2 rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-black disabled:cursor-wait disabled:opacity-60"
      >
        <Download className="h-4 w-4" />
        {loading ? 'Preparing PDF...' : 'Download Report (PDF)'}
      </button>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {loading && <p role="status" className="text-xs text-slate-500">{persisted ? 'Retrieving your saved report.' : 'Preparing your report from this assessment result.'}</p>}
    </div>
  );
}
