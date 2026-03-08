import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  CheckCircle2, 
  XCircle, 
  ChevronRight, 
  ChevronLeft, 
  RotateCcw, 
  Rocket, 
  Trophy,
  Filter,
  Info,
  ExternalLink,
  Clock,
  Zap,
  Star,
  Loader2,
  Sparkles
} from 'lucide-react';
import { GoogleGenAI, Type } from "@google/genai";
import { Question, Difficulty, Category } from './types';
import { QUESTIONS as STATIC_QUESTIONS } from './data/questions';

const TIME_LIMIT = 20;
const QUESTION_COUNT = 10;

export default function App() {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [userAnswers, setUserAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState<Record<string, boolean>>({});
  const [showExplanation, setShowExplanation] = useState<Record<string, boolean>>({});
  const [filterDifficulty, setFilterDifficulty] = useState<Difficulty | 'All'>('All');
  const [filterCategory, setFilterCategory] = useState<Category | 'All'>('All');
  const [isFinished, setIsFinished] = useState(false);
  const [timeLeft, setTimeLeft] = useState(TIME_LIMIT);
  const [timerActive, setTimerActive] = useState(false);

  const ai = useMemo(() => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === "undefined") {
      console.error("GEMINI_API_KEY is missing. Please set it in your environment variables.");
      return null;
    }
    return new GoogleGenAI({ apiKey });
  }, []);

  const generateQuestions = useCallback(async () => {
    if (!ai) {
      // Fallback to static questions if AI is not configured
      const shuffled = [...STATIC_QUESTIONS].sort(() => Math.random() - 0.5).slice(0, QUESTION_COUNT);
      setQuestions(shuffled);
      setIsLoading(false);
      setTimeLeft(TIME_LIMIT);
      setTimerActive(true);
      return;
    }
    setIsLoading(true);
    setIsFinished(false);
    setCurrentIndex(0);
    setUserAnswers({});
    setSubmitted({});
    setShowExplanation({});
    
    try {
      const difficultyDesc = filterDifficulty === 'All' ? '小学1-6年级随机难度' : filterDifficulty;
      const categoryDesc = filterCategory === 'All' ? '各类基础语法和单词' : filterCategory;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `你是一个小学英语老师。请为小学生生成 ${QUESTION_COUNT} 道英语语法/单词填空题。
        难度要求：${difficultyDesc}。
        分类要求：${categoryDesc}。
        
        要求：
        1. 句子中使用 '______' 作为空格。
        2. 选项必须是 4 个，且包含 1 个正确答案和 3 个干扰项。
        3. 详解 (explanation) 必须包含：rule (语法规则/单词释义), example (一个简单的例句), commonMistake (常见错误辨析)。
        4. 详解内容必须使用中文。
        5. 难度 (difficulty) 必须是以下之一：'1-2年级', '3-4年级', '5-6年级'。
        6. 分类 (category) 必须是以下之一：'单词辨析', '基础语法', '日常用语', '名词复数', '时态练习'。`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                sentence: { type: Type.STRING },
                options: { 
                  type: Type.ARRAY,
                  items: { type: Type.STRING }
                },
                correctAnswer: { type: Type.STRING },
                explanation: {
                  type: Type.OBJECT,
                  properties: {
                    rule: { type: Type.STRING },
                    example: { type: Type.STRING },
                    commonMistake: { type: Type.STRING }
                  },
                  required: ["rule", "example", "commonMistake"]
                },
                difficulty: { type: Type.STRING },
                category: { type: Type.STRING }
              },
              required: ["id", "sentence", "options", "correctAnswer", "explanation", "difficulty", "category"]
            }
          }
        }
      });

      const generatedData = JSON.parse(response.text || "[]") as Question[];
      if (generatedData.length > 0) {
        setQuestions(generatedData);
      } else {
        throw new Error("Empty questions returned");
      }
    } catch (error) {
      console.error("Failed to generate questions:", error);
      // Fallback to static questions if AI fails
      const shuffled = [...STATIC_QUESTIONS].sort(() => Math.random() - 0.5).slice(0, QUESTION_COUNT);
      setQuestions(shuffled);
    } finally {
      setIsLoading(false);
      setTimeLeft(TIME_LIMIT);
      setTimerActive(true);
    }
  }, [ai, filterDifficulty, filterCategory]);

  // Initial load
  useEffect(() => {
    generateQuestions();
  }, []);

  const currentQuestion = questions[currentIndex];

  const handleSubmit = useCallback(() => {
    if (!currentQuestion) return;
    if (!userAnswers[currentQuestion.id] && timeLeft > 0) return;
    setSubmitted(prev => ({ ...prev, [currentQuestion.id]: true }));
    setShowExplanation(prev => ({ ...prev, [currentQuestion.id]: true }));
    setTimerActive(false);
  }, [currentQuestion, userAnswers, timeLeft]);

  // Timer logic
  useEffect(() => {
    if (!timerActive || isFinished || !currentQuestion || isLoading) return;

    if (timeLeft === 0) {
      handleSubmit();
      return;
    }

    const timer = setInterval(() => {
      setTimeLeft(prev => prev - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [timeLeft, timerActive, isFinished, currentQuestion, handleSubmit, isLoading]);

  const handleSelectOption = (option: string) => {
    if (!currentQuestion || submitted[currentQuestion.id]) return;
    setUserAnswers(prev => ({ ...prev, [currentQuestion.id]: option }));
  };

  const handleNext = () => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex(prev => prev + 1);
      setTimeLeft(TIME_LIMIT);
      setTimerActive(true);
    } else {
      setIsFinished(true);
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex(prev => prev - 1);
      setTimerActive(false);
    }
  };

  const handleReset = () => {
    generateQuestions();
  };

  const calculateScore = () => {
    let correct = 0;
    questions.forEach(q => {
      if (userAnswers[q.id] === q.correctAnswer) {
        correct++;
      }
    });
    return correct;
  };

  const getEncouragement = (score: number, total: number) => {
    const ratio = score / total;
    if (ratio === 1) return "你是最棒的太空小英雄！🚀";
    if (ratio >= 0.8) return "能量满满，继续探索宇宙！✨";
    if (ratio >= 0.6) return "不错，正在接近目标星球！🛰️";
    return "别灰心，下次一定能成功着陆！👨‍🚀";
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-cyber-bg flex flex-col items-center justify-center p-6 font-sans text-white">
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-center space-y-6"
        >
          <div className="relative">
            <Loader2 className="w-16 h-16 text-cyber-neon-blue animate-spin mx-auto" />
            <Sparkles className="w-6 h-6 text-cyber-neon-pink absolute top-0 right-0 animate-pulse" />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-cyber-neon-blue cyber-neon-text animate-pulse">正在同步星际知识库...</h2>
            <p className="text-white/40 text-sm font-mono">正在为您生成全新的挑战题目</p>
          </div>
          <div className="flex gap-1 justify-center">
            {[0, 1, 2].map(i => (
              <motion.div 
                key={i}
                animate={{ scale: [1, 1.5, 1], opacity: [0.3, 1, 0.3] }}
                transition={{ repeat: Infinity, duration: 1, delay: i * 0.2 }}
                className="w-2 h-2 bg-cyber-neon-blue rounded-full"
              />
            ))}
          </div>
        </motion.div>
      </div>
    );
  }

  if (isFinished) {
    const score = calculateScore();
    const total = questions.length;
    return (
      <div className="min-h-screen bg-cyber-bg flex items-center justify-center p-4 font-sans">
        <motion.div 
          initial={{ opacity: 0, scale: 0.9, rotateY: 90 }}
          animate={{ opacity: 1, scale: 1, rotateY: 0 }}
          className="cyber-card p-8 max-w-md w-full text-center space-y-6 border-cyber-neon-pink shadow-[0_0_30px_rgba(255,0,255,0.2)]"
        >
          <div className="w-24 h-24 bg-cyber-neon-pink/20 rounded-full flex items-center justify-center mx-auto border border-cyber-neon-pink shadow-[0_0_20px_rgba(255,0,255,0.4)]">
            <Trophy className="w-12 h-12 text-cyber-neon-pink" />
          </div>
          <div className="space-y-2">
            <h2 className="text-3xl font-bold text-white cyber-neon-text">任务报告</h2>
            <p className="text-cyber-neon-blue/60">能量收集进度</p>
            <div className="text-5xl font-black text-cyber-neon-green cyber-neon-text">
              {score} <span className="text-2xl text-gray-500">/ {total}</span>
            </div>
          </div>
          <p className="text-lg font-medium text-cyber-neon-yellow">{getEncouragement(score, total)}</p>
          <div className="pt-4 space-y-3">
            <button 
              onClick={handleReset}
              className="w-full py-3 bg-cyber-neon-blue text-black rounded-xl font-bold hover:bg-white transition-all flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(0,243,255,0.5)]"
            >
              <RotateCcw className="w-5 h-5" /> 重新启航 (生成新题)
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  const isCorrect = userAnswers[currentQuestion?.id] === currentQuestion?.correctAnswer;
  const isSubmitted = submitted[currentQuestion?.id];

  return (
    <div className="min-h-screen bg-cyber-bg text-white font-sans pb-12 overflow-hidden">
      {/* Header */}
      <header className="bg-cyber-dark-blue/80 backdrop-blur-md border-b border-cyber-neon-blue/30 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-cyber-neon-blue rounded-lg flex items-center justify-center shadow-[0_0_10px_rgba(0,243,255,0.5)]">
              <Rocket className="w-5 h-5 text-black" />
            </div>
            <h1 className="text-lg font-bold tracking-tighter text-cyber-neon-blue cyber-neon-text">CYBER-ENGLISH</h1>
          </div>
          <div className="flex items-center gap-6">
            {/* Timer */}
            <div className="flex items-center gap-2">
              <Clock className={`w-5 h-5 ${timeLeft <= 5 ? 'text-cyber-neon-pink animate-pulse' : 'text-cyber-neon-yellow'}`} />
              <div className="relative w-24 h-4 bg-gray-800 rounded-full overflow-hidden border border-gray-700">
                <motion.div 
                  className={`h-full ${timeLeft <= 5 ? 'bg-cyber-neon-pink' : 'bg-cyber-neon-yellow'}`}
                  initial={{ width: '100%' }}
                  animate={{ width: `${(timeLeft / TIME_LIMIT) * 100}%` }}
                  transition={{ duration: 1, ease: 'linear' }}
                />
              </div>
              <span className={`text-sm font-mono font-bold ${timeLeft <= 5 ? 'text-cyber-neon-pink' : 'text-cyber-neon-yellow'}`}>
                {timeLeft}s
              </span>
            </div>
            <div className="hidden sm:flex items-center gap-2 text-xs font-mono text-cyber-neon-blue/60">
              <span>{currentIndex + 1} / {questions.length}</span>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 pt-8 space-y-6">
        {/* Filters */}
        <div className="flex flex-wrap gap-3 items-center">
          <div className="flex items-center gap-2 bg-cyber-dark-blue/50 px-3 py-1.5 rounded-full border border-cyber-neon-blue/30 text-sm shadow-sm">
            <Filter className="w-4 h-4 text-cyber-neon-blue" />
            <select 
              value={filterDifficulty} 
              onChange={(e) => { setFilterDifficulty(e.target.value as any); }}
              className="bg-transparent outline-none font-medium text-cyber-neon-blue"
            >
              <option value="All" className="bg-cyber-dark-blue">所有年级</option>
              {Object.values(Difficulty).map(d => <option key={d} value={d} className="bg-cyber-dark-blue">{d}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2 bg-cyber-dark-blue/50 px-3 py-1.5 rounded-full border border-cyber-neon-blue/30 text-sm shadow-sm">
            <select 
              value={filterCategory} 
              onChange={(e) => { setFilterCategory(e.target.value as any); }}
              className="bg-transparent outline-none font-medium text-cyber-neon-blue"
            >
              <option value="All" className="bg-cyber-dark-blue">所有分类</option>
              {Object.values(Category).map(c => <option key={c} value={c} className="bg-cyber-dark-blue">{c}</option>)}
            </select>
          </div>
          <button 
            onClick={generateQuestions}
            className="px-4 py-1.5 bg-cyber-neon-pink/20 border border-cyber-neon-pink text-cyber-neon-pink rounded-full text-sm font-bold hover:bg-cyber-neon-pink hover:text-white transition-all flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4" /> 刷新题目
          </button>
        </div>

        {/* Question Card */}
        {currentQuestion && (
          <motion.div 
            key={currentQuestion.id}
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            className="cyber-card overflow-hidden relative"
          >
            {/* Decorative scanline */}
            <div className="absolute top-0 left-0 w-full h-1 bg-cyber-neon-blue/20 animate-[scan_4s_linear_infinite]" />
            
            <div className="p-6 sm:p-10 space-y-8">
              {/* Tags */}
              <div className="flex gap-2">
                <span className="px-3 py-1 border border-cyber-neon-blue/50 text-cyber-neon-blue text-[10px] font-black rounded-md uppercase tracking-widest bg-cyber-neon-blue/10">
                  {currentQuestion.difficulty}
                </span>
                <span className="px-3 py-1 border border-cyber-neon-green/50 text-cyber-neon-green text-[10px] font-black rounded-md uppercase tracking-widest bg-cyber-neon-green/10">
                  {currentQuestion.category}
                </span>
              </div>

              {/* Sentence with Blanks */}
              <div className="text-2xl sm:text-3xl font-bold leading-relaxed text-white cyber-neon-text">
                {currentQuestion.sentence.split('______').map((part, i, arr) => (
                  <React.Fragment key={i}>
                    {part}
                    {i < arr.length - 1 && (
                      <span 
                        className={`inline-flex items-center justify-center min-w-[140px] px-4 py-1 mx-2 border-b-2 transition-all duration-300 ${
                          isSubmitted 
                            ? isCorrect 
                              ? 'border-cyber-neon-green text-cyber-neon-green bg-cyber-neon-green/10' 
                              : 'border-cyber-neon-pink text-cyber-neon-pink bg-cyber-neon-pink/10 cyber-glitch'
                            : userAnswers[currentQuestion.id]
                              ? 'border-cyber-neon-blue text-cyber-neon-blue bg-cyber-neon-blue/10'
                              : 'border-gray-700 text-gray-700'
                        }`}
                      >
                        {userAnswers[currentQuestion.id] || '......'}
                      </span>
                    )}
                  </React.Fragment>
                ))}
              </div>

              {/* Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {currentQuestion.options.map((option) => (
                  <button
                    key={option}
                    disabled={isSubmitted}
                    onClick={() => handleSelectOption(option)}
                    className={`p-4 rounded-xl border-2 text-left transition-all flex items-center justify-between group relative overflow-hidden ${
                      userAnswers[currentQuestion.id] === option
                        ? isSubmitted
                          ? isCorrect
                            ? 'border-cyber-neon-green bg-cyber-neon-green/10 text-cyber-neon-green'
                            : 'border-cyber-neon-pink bg-cyber-neon-pink/10 text-cyber-neon-pink'
                          : 'border-cyber-neon-blue bg-cyber-neon-blue/20 text-cyber-neon-blue shadow-[0_0_15px_rgba(0,243,255,0.3)]'
                        : 'border-white/5 hover:border-cyber-neon-blue/40 hover:bg-white/5 text-white/60'
                    }`}
                  >
                    <span className="text-lg font-bold font-mono">{option}</span>
                    {userAnswers[currentQuestion.id] === option && (
                      isSubmitted ? (
                        isCorrect ? <CheckCircle2 className="w-6 h-6 text-cyber-neon-green" /> : <XCircle className="w-6 h-6 text-cyber-neon-pink" />
                      ) : (
                        <Zap className="w-5 h-5 text-cyber-neon-blue animate-pulse" />
                      )
                    )}
                  </button>
                ))}
              </div>

              {/* Action Bar */}
              <div className="pt-6 flex items-center justify-between border-t border-white/10">
                <div className="flex gap-2">
                  <button 
                    onClick={handlePrev}
                    disabled={currentIndex === 0}
                    className="p-3 rounded-xl border border-white/10 text-white/30 hover:text-cyber-neon-blue hover:border-cyber-neon-blue/50 disabled:opacity-10 transition-all"
                  >
                    <ChevronLeft className="w-6 h-6" />
                  </button>
                  <button 
                    onClick={handleNext}
                    className="p-3 rounded-xl border border-white/10 text-white/30 hover:text-cyber-neon-blue hover:border-cyber-neon-blue/50 transition-all"
                  >
                    <ChevronRight className="w-6 h-6" />
                  </button>
                </div>

                {!isSubmitted ? (
                  <button
                    onClick={handleSubmit}
                    disabled={!userAnswers[currentQuestion.id]}
                    className="px-8 py-3 bg-cyber-neon-blue text-black rounded-xl font-black hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed transition-all shadow-[0_0_20px_rgba(0,243,255,0.4)]"
                  >
                    确认发射
                  </button>
                ) : (
                  <button
                    onClick={handleNext}
                    className="px-8 py-3 bg-cyber-neon-pink text-white rounded-xl font-black hover:bg-white hover:text-black transition-all shadow-[0_0_20px_rgba(255,0,255,0.4)] flex items-center gap-2"
                  >
                    {currentIndex === questions.length - 1 ? '任务完成' : '跃迁下一题'} <ChevronRight className="w-5 h-5" />
                  </button>
                )}
              </div>
            </div>

            {/* Explanation Card */}
            <AnimatePresence>
              {showExplanation[currentQuestion.id] && (
                <motion.div 
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="bg-black/40 border-t border-white/10"
                >
                  <div className="p-8 space-y-6">
                    <div className="flex items-center gap-2 text-cyber-neon-yellow font-bold">
                      <Star className="w-5 h-5" />
                      <span className="tracking-tighter">星际导航解析</span>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                      <div className="space-y-4">
                        <div>
                          <h4 className="text-[10px] font-black text-white/40 uppercase tracking-[0.2em] mb-1">核心协议</h4>
                          <p className="text-white/80 leading-relaxed text-sm">{currentQuestion.explanation.rule}</p>
                        </div>
                        <div>
                          <h4 className="text-[10px] font-black text-white/40 uppercase tracking-[0.2em] mb-1">通讯范例</h4>
                          <p className="text-cyber-neon-blue italic font-mono text-sm">"{currentQuestion.explanation.example}"</p>
                        </div>
                      </div>
                      <div className="bg-cyber-neon-pink/5 p-5 rounded-2xl border border-cyber-neon-pink/20 shadow-inner">
                        <h4 className="text-[10px] font-black text-cyber-neon-pink uppercase tracking-[0.2em] mb-2 flex items-center gap-1">
                          <Zap className="w-3 h-3" /> 干扰信号辨析
                        </h4>
                        <p className="text-white/60 text-xs leading-relaxed">{currentQuestion.explanation.commonMistake}</p>
                      </div>
                    </div>

                    <div className="pt-4 flex justify-end">
                      <a href="#" className="text-cyber-neon-blue text-xs font-bold flex items-center gap-1 hover:cyber-neon-text">
                        同步更多星际知识库 <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}

        {/* Tips */}
        <div className="bg-cyber-neon-blue/5 border border-cyber-neon-blue/20 rounded-2xl p-4 flex gap-3">
          <Info className="w-5 h-5 text-cyber-neon-blue shrink-0 mt-0.5" />
          <p className="text-xs text-cyber-neon-blue/80 font-mono">
            <span className="font-bold">系统提示：</span> 倒计时归零前未选择答案将自动判定为任务失败。保持专注，指挥官！
          </p>
        </div>
      </main>

      <style>{`
        @keyframes scan {
          from { top: 0; }
          to { top: 100%; }
        }
      `}</style>
    </div>
  );
}
