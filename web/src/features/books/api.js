// Books service: the only place that knows the server addresses for this feature.
import { api } from '../../lib';

export const booksApi = {
  list: () => api.get('/books'),
  create: (b) => api.post('/books', b),
  update: (id, patch) => api.patch(`/books/${id}`, patch),
  remove: (id) => api.del(`/books/${id}`), // its learnings are kept, just unlinked
  learnings: (id) => api.get(`/learnings?bookId=${encodeURIComponent(id)}`),
  learningsAll: () => api.get('/learnings'), // to count each book's learnings on the list
  summarize: (id) => api.post(`/books/${id}/summary`), // Gemini; returns the book with .summary
  readPhoto: (image, mimeType) => api.post('/ocr', { image, mimeType }), // Gemini; { text }
};

// Whole days between two YYYY-MM-DD dates (both counted), e.g. started and finished on the same day = 1.
export const daysBetween = (a, b) => Math.max(1, Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1);
