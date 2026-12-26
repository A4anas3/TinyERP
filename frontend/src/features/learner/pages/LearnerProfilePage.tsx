import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, FileText, Star, Upload } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { useToast } from '@/context/ToastContext';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { DateTime } from '@/components/erp/DateTime';
import { FileField } from '@/components/erp/FileField';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/erp/States';
import { learnerApi } from '../api';
import type { DocumentType, ReviewOfferStatus, ReviewResponse } from '../types';

export function LearnerProfilePage() {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const learnerQuery = useQuery({
    queryKey: queryKeys.me.learner(),
    queryFn: ({ signal }) => learnerApi.getMyLearner(signal),
  });

  const learnerId = learnerQuery.data?.id;
  const docsQuery = useQuery({
    queryKey: learnerId ? queryKeys.learners.documents(learnerId) : ['learners', 'documents', 'none'],
    queryFn: ({ signal }) => learnerApi.listDocuments(learnerId!, signal),
    enabled: Boolean(learnerId),
  });

  const [docType, setDocType] = useState<DocumentType>('ID_PROOF');
  const [idLastFour, setIdLastFour] = useState('');
  const [uploadedFile, setUploadedFile] = useState<{
    filePath: string;
    fileName: string;
    mimeType: string;
  } | null>(null);

  const addDocMutation = useMutation({
    mutationFn: () => {
      if (!learnerId || !uploadedFile) throw new Error('Please upload a file first.');
      return learnerApi.addDocument(learnerId, {
        docType,
        idLastFour: idLastFour.trim() || undefined,
        filePath: uploadedFile.filePath,
        fileName: uploadedFile.fileName,
        mimeType: uploadedFile.mimeType,
      });
    },
    onSuccess: () => {
      setUploadedFile(null);
      setIdLastFour('');
      pushToast({ title: 'Document uploaded for verification', tone: 'success' });
      if (learnerId) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.learners.documents(learnerId) });
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.me.learner() });
    },
    onError: (err) => {
      pushToast({
        title: 'Could not save document',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    },
  });

  const [reviewDrafts, setReviewDrafts] = useState<
    Record<string, { rating: number; comment: string; offerStatus?: ReviewOfferStatus }>
  >({});

  const reviewMutation = useMutation({
    mutationFn: (review: ReviewResponse) => {
      const draft = reviewDrafts[review.id] ?? { rating: 5, comment: '' };
      return learnerApi.submitReview(review.id, {
        rating: draft.rating,
        comment: draft.comment.trim() || undefined,
        offerStatus: draft.offerStatus,
      });
    },
    onSuccess: () => {
      pushToast({ title: 'Review submitted — thank you!', tone: 'success' });
      void queryClient.invalidateQueries({ queryKey: queryKeys.me.learner() });
    },
    onError: (err) => {
      pushToast({
        title: 'Could not submit review',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    },
  });

  if (learnerQuery.isLoading) {
    return (
      <div className="space-y-4">
        <ModuleHeader title="Profile & Documents" />
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  if (learnerQuery.isError) {
    return (
      <div className="space-y-4">
        <ModuleHeader title="Profile & Documents" />
        <ErrorState error={learnerQuery.error} onRetry={() => void learnerQuery.refetch()} />
      </div>
    );
  }

  const learner = learnerQuery.data;

  return (
    <div className="space-y-4">
      <ModuleHeader
        title="Profile & Documents"
        subtitle="Review your personal details, upload documents securely, and submit course reviews."
      />

      {/* Personal info */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm sm:text-base">My Details</CardTitle>
          <CardDescription>Contact the school office if any personal field needs correction.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3 sm:text-sm">
            <div>
              <dt className="text-slate-600">Learner No</dt>
              <dd className="font-mono font-semibold text-black">{learner?.learnerNo}</dd>
            </div>
            <div>
              <dt className="text-slate-600">Full Name</dt>
              <dd className="font-semibold text-black">{learner?.fullName}</dd>
            </div>
            <div>
              <dt className="text-slate-600">Phone</dt>
              <dd className="text-black">{learner?.phone ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-600">Email</dt>
              <dd className="text-black">{learner?.email ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-600">Date of Birth</dt>
              <dd><DateTime value={learner?.dateOfBirth} mode="dateOnly" /></dd>
            </div>
            <div>
              <dt className="text-slate-600">Status</dt>
              <dd><Badge tone="primary">{learner?.status ?? '—'}</Badge></dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-slate-600">Address</dt>
              <dd className="text-black">{learner?.address ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-600">Home Pick-up</dt>
              <dd className="text-black">
                {learner?.pickupRequired ? learner.pickupAddress || 'Yes' : 'No'}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      {/* Document upload */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm sm:text-base">Upload Document</CardTitle>
          <CardDescription>
            Submit JPEG, PNG, or PDF files (max 10 MiB). For ID numbers, store only the last 4
            characters.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Document Type" htmlFor="doc-type" required>
              <Select
                id="doc-type"
                value={docType}
                onChange={(e) => setDocType(e.target.value as DocumentType)}
              >
                <option value="ID_PROOF">ID Proof</option>
                <option value="ADDRESS_PROOF">Address Proof</option>
                <option value="PHOTO">Passport Photo</option>
                <option value="AGE_PROOF">Age Proof</option>
                <option value="LEARNER_LICENCE">Learner&apos;s Licence</option>
                <option value="DRIVING_LICENCE">Driving Licence</option>
                <option value="MEDICAL">Medical Certificate</option>
                <option value="OTHER">Other</option>
              </Select>
            </Field>
            <Field
              label="ID Last 4 Characters (optional)"
              htmlFor="doc-last4"
              hint="Never enter full Aadhaar or PAN numbers"
            >
              <Input
                id="doc-last4"
                value={idLastFour}
                maxLength={4}
                onChange={(e) => setIdLastFour(e.target.value.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4))}
                placeholder="e.g. 4821"
              />
            </Field>
          </div>

          <FileField
            label="Document File"
            category="learner-docs"
            required
            onUploaded={({ filePath, fileName, mimeType }) =>
              setUploadedFile({ filePath, fileName, mimeType })
            }
          />

          <div className="flex justify-end">
            <Button
              type="button"
              variant="primary"
              disabled={!uploadedFile}
              loading={addDocMutation.isPending}
              onClick={() => addDocMutation.mutate()}
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Save Document
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Documents list */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm sm:text-base">My Uploaded Documents</CardTitle>
        </CardHeader>
        <CardContent>
          {docsQuery.isLoading ? (
            <LoadingSkeleton rows={3} />
          ) : docsQuery.isError ? (
            <ErrorState error={docsQuery.error} onRetry={() => void docsQuery.refetch()} />
          ) : (docsQuery.data ?? []).length === 0 ? (
            <EmptyState
              title="No documents uploaded yet"
              icon={<FileText className="h-5 w-5" aria-hidden="true" />}
            />
          ) : (
            <ul className="divide-y divide-slate-200">
              {(docsQuery.data ?? []).map((doc) => (
                <li
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs sm:text-sm"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-black">
                        {doc.docType.replace(/_/g, ' ')}
                      </span>
                      {doc.idLastFour && (
                        <span className="font-mono text-xs text-slate-600">
                          ••••{doc.idLastFour}
                        </span>
                      )}
                      <Badge
                        tone={
                          doc.status === 'VERIFIED'
                            ? 'success'
                            : doc.status === 'REJECTED'
                              ? 'danger'
                              : 'warning'
                        }
                      >
                        {doc.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-600">
                      {doc.fileName} · Uploaded <DateTime value={doc.createdAt} mode="date" />
                    </p>
                    {doc.rejectReason && (
                      <p className="mt-1 text-xs font-medium text-rose-700">
                        Rejection reason: {doc.rejectReason}
                      </p>
                    )}
                  </div>
                  {doc.downloadUrl && (
                    <a
                      href={doc.downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-9 items-center gap-1 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      Preview
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Course reviews */}
      <Card id="reviews">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm sm:text-base">
            <Star className="h-4 w-4 text-amber-500" aria-hidden="true" />
            Course Reviews &amp; Offers
          </CardTitle>
        </CardHeader>
        <CardContent>
          {(learner?.reviews ?? []).length === 0 ? (
            <EmptyState
              title="No review requests yet"
              description="After completing your course or passing your RTO test, you can leave a review here."
            />
          ) : (
            <div className="space-y-4">
              {(learner?.reviews ?? []).map((rev) => {
                const draft = reviewDrafts[rev.id] ?? {
                  rating: rev.rating ?? 5,
                  comment: rev.comment ?? '',
                  offerStatus: rev.offerStatus ?? undefined,
                };
                return (
                  <div
                    key={rev.id}
                    className="space-y-3 rounded-lg border border-slate-200 p-3.5 text-xs sm:text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-black">
                        {rev.courseName || 'Course Review'}
                      </p>
                      <Badge tone={rev.submittedAt ? 'success' : 'warning'}>
                        {rev.submittedAt ? 'Submitted' : 'Pending'}
                      </Badge>
                    </div>
                    {rev.submittedAt ? (
                      <div className="space-y-1 text-slate-800">
                        <p>
                          Rating: <strong>{rev.rating} / 5</strong>
                        </p>
                        {rev.comment && <p>{rev.comment}</p>}
                        {rev.offeredCourseName && (
                          <p className="text-xs text-slate-600">
                            Next course offer ({rev.offeredCourseName}):{' '}
                            <strong>{rev.offerStatus ?? '—'}</strong>
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <Field label="Rating" htmlFor={`rev-rating-${rev.id}`}>
                          <Select
                            id={`rev-rating-${rev.id}`}
                            value={String(draft.rating)}
                            onChange={(e) =>
                              setReviewDrafts((prev) => ({
                                ...prev,
                                [rev.id]: { ...draft, rating: Number(e.target.value) },
                              }))
                            }
                          >
                            <option value="5">5 — Excellent</option>
                            <option value="4">4 — Good</option>
                            <option value="3">3 — Satisfactory</option>
                            <option value="2">2 — Needs Improvement</option>
                            <option value="1">1 — Poor</option>
                          </Select>
                        </Field>
                        <Field label="Comment" htmlFor={`rev-comment-${rev.id}`}>
                          <Textarea
                            id={`rev-comment-${rev.id}`}
                            rows={2}
                            value={draft.comment}
                            maxLength={1500}
                            onChange={(e) =>
                              setReviewDrafts((prev) => ({
                                ...prev,
                                [rev.id]: { ...draft, comment: e.target.value },
                              }))
                            }
                          />
                        </Field>
                        {rev.offeredCourseName && (
                          <Field
                            label={`Interested in ${rev.offeredCourseName}?`}
                            htmlFor={`rev-offer-${rev.id}`}
                          >
                            <Select
                              id={`rev-offer-${rev.id}`}
                              value={draft.offerStatus ?? ''}
                              onChange={(e) =>
                                setReviewDrafts((prev) => ({
                                  ...prev,
                                  [rev.id]: {
                                    ...draft,
                                    offerStatus: (e.target.value || undefined) as
                                      | ReviewOfferStatus
                                      | undefined,
                                  },
                                }))
                              }
                            >
                              <option value="">Decide later</option>
                              <option value="ACCEPTED">Yes, contact me</option>
                              <option value="DECLINED">No thanks</option>
                            </Select>
                          </Field>
                        )}
                        <Button
                          type="button"
                          variant="success"
                          size="sm"
                          loading={reviewMutation.isPending && reviewMutation.variables?.id === rev.id}
                          onClick={() => reviewMutation.mutate(rev)}
                        >
                          Submit Review
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
