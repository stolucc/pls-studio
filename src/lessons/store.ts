// Whether the lessons are open, and on which one.

import { create } from 'zustand';

interface LessonsState {
  open: boolean;
  lesson: string;
}

export const useLessons = create<LessonsState>(() => ({ open: false, lesson: 'variance' }));

export const openLessons = (lesson?: string) =>
  useLessons.setState((s) => ({ open: true, lesson: lesson ?? s.lesson }));

export const closeLessons = () => useLessons.setState({ open: false });
