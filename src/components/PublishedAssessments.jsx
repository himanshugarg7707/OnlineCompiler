import { useEffect, useState } from 'react';
import { assessmentLink, assessmentRequest } from '../services/assessmentService';

export default function PublishedAssessments({ revision }) {
  const [items, setItems] = useState([]);
  const [selection, setSelection] = useState(null);
  const [listStatus, setListStatus] = useState('Loading published work…');
  const [reviewStatus, setReviewStatus] = useState('');
  const [review, setReview] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    assessmentRequest('/mine', undefined, controller.signal).then(({ assessments }) => {
      setItems(assessments);
      setListStatus(assessments.length ? '' : 'Your published exams and assignments will appear here.');
    }).catch((error) => {
      if (!controller.signal.aborted) setListStatus(error.message);
    });
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    if (!selection) return;
    const controller = new AbortController();
    const params = new URLSearchParams(selection.page || {});
    assessmentRequest(`/${selection.id}/submissions?${params}`, undefined, controller.signal).then((data) => {
      setReview((previous) => selection.page && previous
        ? { ...data, submissions: [...previous.submissions, ...data.submissions] }
        : data);
      setReviewStatus(data.submissions.length ? '' : 'No submissions yet.');
    }).catch((error) => {
      if (!controller.signal.aborted) setReviewStatus(error.message);
    });
    return () => controller.abort();
  }, [selection]);

  return (
    <section className="exam-library-container">
      <h3>Published Exams and Assignments</h3>
      {listStatus && <p role="status">{listStatus}</p>}
      <div className="saved-exams-grid">
        {items.map((item) => (
          <article className="saved-exam-card" key={item.id}>
            <div className="saved-exam-info">
              <h4>{item.title}</h4>
              <p>{item.kind === 'assignment' ? 'Coding assignment' : 'Exam'}</p>
            </div>
            <div className="saved-exam-actions">
              <a className="btn-use-saved" href={assessmentLink(item.id)} target="_blank" rel="noreferrer">Open link</a>
              {item.kind === 'assignment' && (
                <button className="btn-use-saved" onClick={() => {
                  setReview(null);
                  setReviewStatus('Loading submissions…');
                  setSelection({ id: item.id, title: item.title });
                }}>Review submissions</button>
              )}
            </div>
          </article>
        ))}
      </div>
      {selection && (
        <section className="assignment-review">
          <h3>{selection.title} submissions</h3>
          <p>Sample-test scores come from the candidate’s browser. Open a submission to review the source code.</p>
          {reviewStatus && <p role="status">{reviewStatus}</p>}
          {review?.submissions.map((submission) => (
            <details className="assignment-review-item" key={`${submission.userId}-${submission.id}`}>
              <summary>{submission.username} · {new Date(submission.createdAt).toLocaleString()} · {submission.percentage}% sample tests</summary>
              {review.questions.map((question) => (
                <div key={question.id}>
                  <h4>{question.title} · {submission.languages[question.id]}</h4>
                  <pre>{submission.answers[question.id] || 'No code submitted.'}</pre>
                </div>
              ))}
            </details>
          ))}
          {review?.next && (
            <button className="btn-use-saved" disabled={reviewStatus === 'Loading submissions…'} onClick={() => {
              setReviewStatus('Loading submissions…');
              setSelection({ ...selection, page: review.next });
            }}>Load more submissions</button>
          )}
        </section>
      )}
    </section>
  );
}
