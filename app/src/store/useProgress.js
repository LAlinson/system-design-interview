import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useProgress = create(
  persist(
    (set, get) => ({
      completed: [],         // topic ids completed
      quizScores: {},        // { topicId: score }

      complete: (topicId) =>
        set((s) => ({
          completed: s.completed.includes(topicId)
            ? s.completed
            : [...s.completed, topicId],
        })),

      saveScore: (topicId, score) =>
        set((s) => ({ quizScores: { ...s.quizScores, [topicId]: score } })),

      isCompleted: (topicId) => get().completed.includes(topicId),

      getScore: (topicId) => get().quizScores[topicId] ?? null,

      totalCompleted: () => get().completed.length,

      reset: () => set({ completed: [], quizScores: {} }),
    }),
    { name: 'sd-progress' }
  )
);
