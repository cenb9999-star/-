export enum Difficulty {
  Grade1_2 = '1-2年级',
  Grade3_4 = '3-4年级',
  Grade5_6 = '5-6年级',
}

export enum Category {
  Vocabulary = '单词辨析',
  Grammar = '基础语法',
  DailyEnglish = '日常用语',
  Plural = '名词复数',
  Tense = '时态练习',
}

export interface Question {
  id: string;
  sentence: string; // Use [blank] as placeholder
  options: string[];
  correctAnswer: string;
  explanation: {
    rule: string;
    example: string;
    commonMistake: string;
  };
  difficulty: Difficulty;
  category: Category;
}
