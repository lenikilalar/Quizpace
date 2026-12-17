export type OptionKey = 'A' | 'B' | 'C' | 'D';

export type GameMode = 'shared_device' | 'individual_device';

export type SessionStatus =
  | 'lobby'
  | 'question'
  | 'question_result'
  | 'podium'
  | 'leaderboard'
  | 'finished';

export interface Profile {
  id: string;
  full_name: string;
  school_name: string;
  email: string;
  created_at: string;
  updated_at: string;
}

export interface Quiz {
  id: string;
  teacher_id: string;
  title: string;
  created_at: string;
  updated_at: string;
  question_count?: number;
}

export interface Question {
  id: string;
  quiz_id: string;
  order_index: number;
  question_text: string;
  image_url: string | null;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: OptionKey;
  time_limit_seconds: number;
  created_at?: string;
  updated_at?: string;
}

export interface QuestionDraft {
  id?: string;
  localId: string;
  question_text: string;
  image_url: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: OptionKey;
  time_limit_seconds: number;
}

export interface GameSession {
  id: string;
  quiz_id: string;
  teacher_id: string;
  join_code: string;
  mode: GameMode;
  class_name: string;
  status: SessionStatus;
  current_question_index: number;
  total_questions: number;
  question_started_at: string | null;
  question_closed_at: string | null;
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
}

export interface Participant {
  id: string;
  session_id: string;
  name: string;
  score: number;
  correct_count: number;
  created_at?: string;
}

export interface PublicQuestion {
  order_index: number;
  question_text: string;
  image_url: string | null;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  time_limit_seconds: number;
}

export interface OptionCounts {
  A: number;
  B: number;
  C: number;
  D: number;
}

export interface PublicSessionState {
  found: boolean;
  server_now?: string;
  session?: {
    id: string;
    join_code: string;
    quiz_title: string;
    mode: GameMode;
    class_name: string;
    status: SessionStatus;
    current_question_index: number;
    total_questions: number;
    question_started_at: string | null;
    question_closed_at: string | null;
  };
  participants?: Array<{
    id: string;
    name: string;
    score?: number;
    correct_count?: number;
  }>;
  answered_participant_ids?: string[];
  question?: PublicQuestion | null;
  result?: {
    correct_option: OptionKey;
    counts: OptionCounts;
    my_result: {
      answered: boolean;
      selected_option: OptionKey | null;
      is_correct: boolean;
      points_awarded: number;
      total_score: number;
      correct_count: number;
      rank: number | null;
    } | null;
  } | null;
  leaderboard?: Array<{
    id: string;
    name: string;
    score: number;
    correct_count: number;
    rank: number;
  }> | null;
  me?: {
    id: string;
    name: string;
    answered: boolean;
    score: number | null;
    correct_count: number | null;
    rank: number | null;
  } | null;
}
