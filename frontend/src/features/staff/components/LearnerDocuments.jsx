import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ExternalLink, Upload } from 'lucide-react';
import { resolveApiUrl } from '@/config/env';
import { queryKeys } from '@/lib/queryKeys';
import { useToast } from '@/context/ToastContext';
import { EmptyState, ErrorState, FileField, LoadingSkeleton } from '@/components/erp';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { staffApi } from '../api';
import { documentLabel, errorDescription } from '../utils';
import { ReasonConfirmDialog, StatusBadge } from './StaffShared';

export function LearnerDocuments({ learnerId, missingDocuments = [] }) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const [docOpen, setDocOpen] = useState(false);
  const [docType, setDocType] = useState('ID_PROOF');
  const [docLastFour, setDocLastFour] = useState('');
  const [uploadedDoc, setUploadedDoc] = useState(null);
  const [rejectDocId, setRejectDocId] = useState(null);

  const docsQuery = useQuery({
    queryKey: queryKeys.learners.documents(learnerId),
    queryFn: ({ signal }) => staffApi.listLearnerDocuments(learnerId, signal),
    enabled: Boolean(learnerId),
  });

  const refreshDocuments = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.learners.all() });
    void queryClient.invalidateQueries({ queryKey: queryKeys.licenceCases.all() });
    void queryClient.invalidateQueries({ queryKey: queryKeys.today.staff() });
  };

  const openUpload = () => {
    const missing = missingDocuments.find(type =>
      !docsQuery.data?.some(doc => doc.docType === type && doc.status === 'UPLOADED'),
    );
    setDocType(missing ?? missingDocuments[0] ?? 'ID_PROOF');
    setUploadedDoc(null);
    setDocLastFour('');
    setDocOpen(true);
  };

  const addDocMutation = useMutation({
    mutationFn: () => {
      if (!uploadedDoc) throw new Error('Please upload a file first.');
      return staffApi.addLearnerDocument(learnerId, {
        docType,
        idLastFour: docLastFour.trim() || null,
        ...uploadedDoc,
      });
    },
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Document saved' });
      setDocOpen(false);
      setUploadedDoc(null);
      setDocLastFour('');
      refreshDocuments();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Document save failed', description: errorDescription(err) }),
  });

  const verifyDocMutation = useMutation({
    mutationFn: (docId) => staffApi.verifyDocument(docId),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Document verified' });
      refreshDocuments();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Verify failed', description: errorDescription(err) }),
  });

  const rejectDocMutation = useMutation({
    mutationFn: ({ docId, reason }) =>
      staffApi.rejectDocument(docId, reason),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Document rejected' });
      setRejectDocId(null);
      refreshDocuments();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Reject failed', description: errorDescription(err) }),
  });

  return (
    <section className="space-y-3" aria-label="Learner documents">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Documents</h2>
        <Button variant="primary" size="sm" onClick={openUpload} disabled={addDocMutation.isPending}>
          <Upload aria-hidden="true" /> Upload Document
        </Button>
      </div>

      {docsQuery.isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : docsQuery.isError ? (
        <ErrorState error={docsQuery.error} onRetry={() => void docsQuery.refetch()} />
      ) : !docsQuery.data?.length ? (
        <EmptyState title="No documents uploaded" description="Upload ID, address proof, age proof, and photo to complete verification." />
      ) : (
        <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
          {docsQuery.data.map((doc) => (
            <div key={doc.id} className="flex flex-col gap-2 p-3 text-xs sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-black">
                    {documentLabel(doc.docType)}
                    {doc.idLastFour ? ` · •••• ${doc.idLastFour}` : ''}
                  </span>
                  <StatusBadge status={doc.status} />
                </div>
                <p className="wrap-anywhere text-slate-700">{doc.fileName}</p>
                {doc.rejectReason && <p className="text-rose-700">Rejected: {doc.rejectReason}</p>}
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {doc.downloadUrl && (
                  <Button asChild variant="secondary" size="sm">
                    <a href={resolveApiUrl(doc.downloadUrl, 'school')} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="h-3.5 w-3.5" /> Preview
                    </a>
                  </Button>
                )}
                {doc.status !== 'VERIFIED' && (
                  <Button
                    variant="success"
                    size="sm"
                    disabled={verifyDocMutation.isPending || rejectDocMutation.isPending}
                    loading={verifyDocMutation.isPending && verifyDocMutation.variables === doc.id}
                    onClick={() => verifyDocMutation.mutate(doc.id)}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verify
                  </Button>
                )}
                {doc.status !== 'REJECTED' && (
                  <Button
                    variant="ghost"
                    className="text-rose-700 hover:bg-rose-50"
                    size="sm"
                    disabled={verifyDocMutation.isPending || rejectDocMutation.isPending}
                    onClick={() => setRejectDocId(doc.id)}
                  >
                    Reject
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={docOpen} onOpenChange={setDocOpen}>
        <DialogContent title="Upload Learner Document" size="sm">
          <div className="space-y-3">
            <Field label="Document Type" htmlFor="learner-doc-type" required>
              <Select id="learner-doc-type" value={docType} onChange={(e) => setDocType(e.target.value)}>
                {(['ID_PROOF', 'ADDRESS_PROOF', 'AGE_PROOF', 'PHOTO', 'LEARNER_LICENCE', 'DRIVING_LICENCE', 'OTHER']).map((t) => (
                  <option key={t} value={t}>{documentLabel(t)}</option>
                ))}
              </Select>
            </Field>
            <Field label="Last 4 digits of ID (optional)" htmlFor="learner-doc-id" hint="Never store full ID numbers.">
              <Input id="learner-doc-id" maxLength={4} value={docLastFour} onChange={(e) => setDocLastFour(e.target.value)} />
            </Field>
            <FileField
              label="Document File"
              category="learner-docs"
              required
              disabled={addDocMutation.isPending}
              existingFileName={uploadedDoc?.fileName}
              onUploaded={({ filePath, fileName, mimeType }) =>
                setUploadedDoc({ filePath, fileName, mimeType })
              }
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setDocOpen(false)}>Cancel</Button>
              <Button variant="primary" disabled={!uploadedDoc} loading={addDocMutation.isPending} onClick={() => addDocMutation.mutate()}>
                Save Document
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ReasonConfirmDialog
        key={rejectDocId}
        open={Boolean(rejectDocId)}
        onOpenChange={(o) => !o && setRejectDocId(null)}
        title="Reject Document?"
        description="Provide a clear reason so the learner can upload a replacement."
        reasonLabel="Rejection reason"
        confirmLabel="Reject Document"
        loading={rejectDocMutation.isPending}
        onConfirm={(reason) => { if (rejectDocId) rejectDocMutation.mutate({ docId: rejectDocId, reason }); }}
      />
    </section>
  );
}
