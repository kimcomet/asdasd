import React, { useState, useEffect } from 'react';
import { GoogleGenAI } from '@google/genai';

// 🎨 고급 웹툰/인스타툰 화풍 베이스 프롬프트 상수
const BASE_COMIC_STYLE = "A single distinct comic illustration, full panel shot, Korean webtoon style, instatoon style, clean digital line art, flat colors, soft cel-shading, clear ink outlines, modern anime aesthetic";

// 🛠️ 고품질 프롬프트를 Pollinations AI URL로 변환하는 함수
const getWebtoonImageUrl = (prompt) => {
  const cleanPrompt = (prompt || "").replace(/['"„“”]/g, '').trim();
  
  let finalPrompt = cleanPrompt;
  if (!cleanPrompt.toLowerCase().includes("korean webtoon style")) {
    finalPrompt = `${cleanPrompt}, ${BASE_COMIC_STYLE}, single focal point`;
  } else {
    finalPrompt = `${cleanPrompt}, ${BASE_COMIC_STYLE}`;
  }

  const safeSeed = Math.floor(Math.random() * 2000000000);
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(finalPrompt)}?width=512&height=512&nologo=true&seed=${safeSeed}`;
};

// 기본 초기 상태 데이터
const INITIAL_CATEGORY = "현대 썰툰";
const INITIAL_TITLE = "길 가다 5만 원 주웠을 때 레전드 썰";
const INITIAL_SCENES = [
  { 
    text: "하... 통장 잔고 300원, 터덜터덜 집으로 가던 길이었어요.\n배에서는 꼬르륵 소리가 난리도 아니었죠.", 
    image_prompt: "A young man sitting on the floor of a living room, crying with a shocked expression, holding an empty wallet", 
    image_url: "",
    generation_time: null,
    is_loading: false,
    voice_duration: null,
    is_speaking: false,
    sfx: "sigh.mp3" 
  },
  { 
    text: "근데 저 멀리 길바닥에서 반짝거리는 노란 종이 하나...\n헐, 미친... 이거 진짜 5만 원권?!", 
    image_prompt: "A surprised young man finding money on the street, glowing paper bill, wide-eyed expression", 
    image_url: "",
    generation_time: null,
    is_loading: false,
    voice_duration: null,
    is_speaking: false,
    sfx: "surprise.mp3" 
  }
];

export default function App() {
  const [scenes, setScenes] = useState(INITIAL_SCENES);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [inputCategory, setInputCategory] = useState(INITIAL_CATEGORY);
  const [inputTitle, setInputTitle] = useState(INITIAL_TITLE);
  const [selectSpeed, setSelectSpeed] = useState("+30%");

  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [aiTopic, setAiTopic] = useState("");
  const [aiInstructions, setAiInstructions] = useState(""); 
  const [isGlobalLoading, setIsGlobalLoading] = useState(false);
  const [globalLoadingMessage, setGlobalLoadingMessage] = useState("");

  const [isLongFormModalOpen, setIsLongFormModalOpen] = useState(false);
  const [longFormText, setLongFormText] = useState("");

  const currentScene = scenes[currentIndex] || scenes[0] || {};

  // 타이머 추적용 객체 (장면별 시작 시간 기록)
  const [imageStartTimeMap, setImageStartTimeMap] = useState({});

  useEffect(() => {
    return () => {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleResetAll = () => {
    if (window.confirm("작성 중인 내용과 이미지를 초기화하시겠습니까?")) {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      setInputCategory(INITIAL_CATEGORY);
      setInputTitle(INITIAL_TITLE);
      setSelectSpeed("+30%");
      setScenes(INITIAL_SCENES);
      setCurrentIndex(0);
    }
  };

  const handlePlayVoice = (index) => {
    if (!('speechSynthesis' in window)) {
      alert("이 브라우저는 음성 합성을 지원하지 않습니다.");
      return;
    }

    const synth = window.speechSynthesis;
    if (synth.speaking) {
      synth.cancel();
      setScenes(prev => prev.map((s, i) => ({ ...s, is_speaking: false })));
      return;
    }

    const targetText = scenes[index]?.text;
    if (!targetText) return;

    const utterance = new SpeechSynthesisUtterance(targetText);
    utterance.lang = 'ko-KR';
    utterance.rate = 1.0;
    const startTime = Date.now();

    utterance.onstart = () => {
      setScenes(prev => prev.map((s, i) => ({ ...s, is_speaking: i === index })));
    };

    utterance.onend = () => {
      const duration = ((Date.now() - startTime) / 1000).toFixed(1);
      setScenes(prev => prev.map((s, i) => ({
        ...s,
        is_speaking: false,
        voice_duration: i === index ? duration : s.voice_duration
      })));
    };

    utterance.onerror = () => {
      synth.cancel();
      setScenes(prev => prev.map((s, i) => ({ ...s, is_speaking: false })));
    };

    synth.speak(utterance);
  };

  // 🖼️ 이미지 전체 순차 생성 (URL만 바꿔주고 로딩 트리거)
  const handleGenerateAllImages = async (targetScenes) => {
    let updatedScenes = [...(targetScenes || scenes)];
    const newTimes = { ...imageStartTimeMap };

    for (let i = 0; i < updatedScenes.length; i++) {
      updatedScenes[i].is_loading = true;
      updatedScenes[i].generation_time = null;
      setScenes([...updatedScenes]);

      newTimes[i] = Date.now();
      setImageStartTimeMap(newTimes);

      const scene = updatedScenes[i];
      const newUrl = getWebtoonImageUrl(scene.image_prompt || scene.text);
      
      updatedScenes[i].image_url = newUrl;
      setScenes([...updatedScenes]);

      // 각 이미지 로딩 간격을 위해 짧게 대기
      await new Promise(resolve => setTimeout(resolve, 800));
    }
  };

  // 🎨 특정 장면 개별 이미지 새로고침
  const handleRegenerateImage = async (index) => {
    let updatedScenes = [...scenes];
    if (!updatedScenes[index]) return;

    updatedScenes[index].is_loading = true;
    updatedScenes[index].generation_time = null;
    setScenes([...updatedScenes]);

    setImageStartTimeMap(prev => ({ ...prev, [index]: Date.now() }));

    const sceneToUpdate = updatedScenes[index];
    const newImageUrl = getWebtoonImageUrl(sceneToUpdate.image_prompt || sceneToUpdate.text);

    updatedScenes[index].image_url = newImageUrl;
    setScenes(updatedScenes);
  };

  // 브라우저가 이미지를 정상적으로 불러왔을 때 호출 (실제 로딩 완료 시점 측정)
  const handleImageLoaded = (index) => {
    const startTime = imageStartTimeMap[index] || Date.now();
    const duration = ((Date.now() - startTime) / 1000).toFixed(1);

    setScenes(prev => prev.map((s, i) => {
      if (i === index) {
        return { ...s, is_loading: false, generation_time: duration };
      }
      return s;
    }));
  };

  // 이미지 로딩 실패 시 처리
  const handleImageError = (index) => {
    setScenes(prev => prev.map((s, i) => {
      if (i === index) {
        return { ...s, is_loading: false };
      }
      return s;
    }));
  };

  // 💡 Gemini API AI 대본 및 맞춤형 고품질 프롬프트 생성
  const handleGenerateAiScript = async () => {
    if (!aiTopic.trim()) return alert("주제나 키워드를 입력해주세요.");
    setIsAiModalOpen(false);
    setGlobalLoadingMessage("Gemini가 고품질 웹툰 대본과 정교한 일러스트 프롬프트를 작성 중입니다...");
    setIsGlobalLoading(true);

    try {
      const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
      if (!apiKey) {
        alert("Gemini API 키가 설정되지 않았습니다. .env 파일을 확인해주세요.");
        setIsGlobalLoading(false);
        return;
      }

      const ai = new GoogleGenAI({ apiKey });

      const prompt = `
        유튜브 숏츠용 현대 썰툰 대본을 작성해줘. 
        주제: "${aiTopic}"
        추가 가이드라인 및 스토리 틀: "${aiInstructions || '일반적인 공감형 썰툰 스타일로 구성해줘.'}"
        
        조건:
        1. 총 5개 내외의 장면(scenes)으로 구성해줘. 각 장면의 텍스트(text)는 몰입감 있는 구어체 한국어로 작성해줘.
        2. 각 장면마다 이미지 생성에 쓰일 'image_prompt'를 반드시 상세한 **영어**로 작성해줘. 
           - 프롬프트 작성 시 참고할 스타일 묘사 예시: "A single distinct comic illustration, full panel shot, a young man doing [행동/상황 묘사], expressive face, simple background, slice-of-life manhwa scene, no panels, no grid layout, single focal point."
        3. 전체 영상의 제목(title)을 하나 지어줘.
        4. 반드시 아래의 순수 JSON 형식으로만 응답해줘. 마크다운코드블록 기호(\`\`\`json 등)나 다른 설명 문구는 절대 넣지 말고 오직 JSON 문자열만 출력해줘.
        
        JSON 구조:
        {
          "title": "영상 제목",
          "scenes": [
            { "text": "첫 번째 줄\n두 번째 줄", "image_prompt": "A young man looking at something with a shocked expression, simple indoor background", "sfx": "sigh.mp3" },
            { "text": "장면 텍스트", "image_prompt": "A young man walking outside on a street, surprised facial expression", "sfx": "surprise.mp3" }
          ]
        }
      `;

      const response = await ai.models.generateContent({
        model: 'gemini-3.6-flash',
        contents: prompt,
      });

      const rawText = response.text;
      const cleanJsonStr = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
      const parsedData = JSON.parse(cleanJsonStr);

      let newScenes = [];
      if (parsedData.title) setInputTitle(parsedData.title);
      
      if (parsedData.scenes && Array.isArray(parsedData.scenes)) {
        newScenes = parsedData.scenes.map(s => ({
          text: s.text,
          image_prompt: s.image_prompt || s.text,
          image_url: "", 
          generation_time: null,
          is_loading: false,
          voice_duration: null,
          is_speaking: false,
          sfx: s.sfx || ""
        }));
        setScenes(newScenes);
        setCurrentIndex(0);
        setIsGlobalLoading(false);
        
        handleGenerateAllImages(newScenes);
      } else {
        setIsGlobalLoading(false);
      }

    } catch (error) {
      console.error("AI 대본 생성 중 에러 발생:", error);
      alert("대본 생성 중 오류가 발생했습니다.");
      setIsGlobalLoading(false);
    }
  };

  const handleOpenLongForm = () => {
    const combined = scenes.map((s, i) => `[장면 ${i+1}]\n${s.text}`).join('\n\n--- 다음 장면 ---\n\n');
    setLongFormText(combined);
    setIsLongFormModalOpen(true);
  };

  const handleApplyLongForm = () => {
    if (!longFormText.trim()) return alert("내용을 입력해주세요.");
    const rawChunks = longFormText.split(/--- 다음 장면 ---|\n\n\n+/).map(c => c.replace(/\[장면 \d+\]/g, '').trim()).filter(Boolean);
    if (rawChunks.length === 0) return alert("분할할 텍스트가 부족합니다.");

    const newScenes = rawChunks.map((chunk, idx) => ({
      text: chunk,
      image_prompt: scenes[idx]?.image_prompt || chunk,
      image_url: "",
      generation_time: null,
      is_loading: false,
      voice_duration: null,
      is_speaking: false,
      sfx: scenes[idx]?.sfx || ""
    }));

    setScenes(newScenes);
    setCurrentIndex(0);
    setIsLongFormModalOpen(false);
  };

  return (
    <div className="text-white min-h-screen p-6 flex flex-col items-center select-none bg-[#0d0f12]">
      <header className="w-full max-w-5xl flex justify-between items-center mb-6 pb-4 border-b border-gray-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-tr from-emerald-500 to-teal-600 rounded-xl flex items-center justify-center font-black text-xl shadow-lg">썰</div>
          <div>
            <h1 className="text-xl font-black flex items-center gap-2">
              썰툰 숏츠 스튜디오 <span className="text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold">인스타툰 화풍 고정</span>
            </h1>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <button onClick={handleResetAll} className="bg-gray-800 hover:bg-gray-700 text-gray-300 font-bold px-3 py-2.5 rounded-xl text-xs border border-gray-700 transition" title="초기화">
            🔄 초기화
          </button>
          <button onClick={() => handleGenerateAllImages(scenes)} className="bg-rose-600/30 hover:bg-rose-600 text-rose-300 hover:text-white font-bold px-3.5 py-2.5 rounded-xl text-xs border border-rose-500/40 transition">
            🖼️ 이미지 전체 생성
          </button>
          <button onClick={handleOpenLongForm} className="bg-emerald-600/30 hover:bg-emerald-600 text-emerald-300 hover:text-white font-bold px-3.5 py-2.5 rounded-xl text-xs border border-emerald-500/40 transition">
            📝 롱폼 대본 편집
          </button>
          <button onClick={() => setIsAiModalOpen(true)} className="bg-indigo-600/30 hover:bg-indigo-600 text-indigo-300 hover:text-white font-bold px-3.5 py-2.5 rounded-xl text-xs border border-indigo-500/40 transition">
            💡 AI 대본 생성
          </button>
        </div>
      </header>

      {isGlobalLoading && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex flex-col items-center justify-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-500 mb-4"></div>
          <h3 className="text-base font-bold text-white mb-2">{globalLoadingMessage}</h3>
        </div>
      )}

      {/* 💡 AI 대본 생성 모달 창 */}
      {isAiModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#16181d] border border-gray-700 w-full max-w-lg rounded-2xl p-6 shadow-2xl flex flex-col gap-4">
            <div>
              <h3 className="text-base font-extrabold text-indigo-400 mb-1">💡 AI 썰툰 대본 자동 생성</h3>
              <p className="text-[11px] text-gray-400">주제와 원하시는 대본의 전개 방식을 입력해 주세요.</p>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-gray-400 mb-1.5">주제 및 핵심 키워드</label>
              <input 
                type="text" 
                value={aiTopic} 
                onChange={(e) => setAiTopic(e.target.value)} 
                className="w-full bg-[#0d0f12] border border-gray-700 rounded-xl p-3 text-xs text-white font-bold focus:outline-none focus:border-indigo-500" 
                placeholder="예: 청첩장 모임에서 황당한 요구를 받았을 때" 
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-gray-400 mb-1.5">대본 상세 가이드 (프롬프트 / 스토리 틀)</label>
              <textarea 
                value={aiInstructions} 
                onChange={(e) => setAiInstructions(e.target.value)} 
                className="w-full h-28 bg-[#0d0f12] border border-gray-700 rounded-xl p-3 text-xs text-white font-medium focus:outline-none focus:border-indigo-500 resize-none" 
                placeholder="어떤 전개나 톤앤매너로 작성할지 틀을 적어주세요. (예: 처음엔 황당하고 답답한 상황으로 전개되다가, 마지막 장면에서 사이다 복수나 통쾌한 반전 결말로 끝나게 해줘)" 
              />
            </div>

            <div className="flex justify-end gap-2 mt-2">
              <button onClick={() => setIsAiModalOpen(false)} className="px-4 py-2 bg-gray-800 text-xs font-bold rounded-lg hover:bg-gray-700 transition">취소</button>
              <button onClick={handleGenerateAiScript} className="px-4 py-2 bg-indigo-600 text-white text-xs font-bold rounded-lg hover:bg-indigo-500 transition">생성하기</button>
            </div>
          </div>
        </div>
      )}

      {isLongFormModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#16181d] border border-gray-700 w-full max-w-2xl rounded-2xl p-6 shadow-2xl flex flex-col max-h-[90vh]">
            <h3 className="text-base font-extrabold text-emerald-400 mb-1">📝 롱폼 대본 편집</h3>
            <p className="text-[11px] text-gray-400 mb-3">장면별 텍스트를 수정하거나 <code>--- 다음 장면 ---</code> 문구로 각 장면을 나누세요.</p>
            
            <textarea 
              value={longFormText} 
              onChange={(e) => setLongFormText(e.target.value)} 
              className="w-full flex-1 min-h-[300px] bg-[#090a0d] border border-gray-800 rounded-xl p-3 text-xs text-white font-mono focus:outline-none focus:border-emerald-500 mb-4 resize-none"
            />
            
            <div className="flex justify-end gap-2">
              <button onClick={() => setIsLongFormModalOpen(false)} className="px-4 py-2 bg-gray-800 text-xs font-bold rounded-lg hover:bg-gray-700 transition">취소</button>
              <button onClick={handleApplyLongForm} className="px-4 py-2 bg-emerald-600 text-white text-xs font-bold rounded-lg hover:bg-emerald-500 transition">적용하기</button>
            </div>
          </div>
        </div>
      )}

      <main className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* 좌측 미리보기 폰 화면 */}
        <div className="md:col-span-5 flex flex-col items-center">
          <div className="w-[300px] h-[580px] bg-[#090a0d] border-[6px] border-gray-800 rounded-[36px] p-3 flex flex-col justify-between shadow-2xl relative overflow-hidden">
            <div className="absolute top-3 left-1/2 -translate-x-1/2 w-24 h-4 bg-gray-800 rounded-full z-20"></div>
            
            <div className="pt-6 px-2 flex justify-between items-center z-10">
              <span className="bg-gray-800 text-gray-300 text-[10px] font-bold px-2.5 py-1 rounded-full">{inputCategory}</span>
              <span className="text-[10px] font-black text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">{selectSpeed}</span>
            </div>

            <div className="my-auto flex flex-col items-center">
              <div className="text-center font-black text-sm text-amber-300 mb-3 px-3 line-clamp-2 drop-shadow leading-snug">
                {inputTitle}
              </div>
              
              <div className="w-52 h-52 bg-gray-900 rounded-2xl overflow-hidden border border-gray-800 shadow-inner flex items-center justify-center relative group">
                {currentScene.image_url ? (
                  <>
                    {currentScene.is_loading && (
                      <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-10">
                        <div className="w-6 h-6 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
                      </div>
                    )}
                    <img 
                      src={currentScene.image_url} 
                      alt="Scene Illustration" 
                      className="w-full h-full object-cover"
                      onLoad={() => handleImageLoaded(currentIndex)}
                      onError={() => handleImageError(currentIndex)}
                    />
                  </>
                ) : (
                  <span className="text-xs text-gray-500 font-bold">이미지 생성 대기중</span>
                )}
              </div>

              <div className="w-full mt-4 bg-black/70 backdrop-blur-md border border-white/10 rounded-xl p-3 text-center min-h-[64px] flex items-center justify-center shadow-lg">
                <p className="text-xs font-bold leading-relaxed whitespace-pre-wrap text-white">
                  {currentScene.text || "내용을 입력해주세요."}
                </p>
              </div>
            </div>

            <div className="pb-2 flex justify-between items-center px-2 text-[11px] text-gray-500 font-bold">
              <span>장면 {currentIndex + 1} / {scenes.length}</span>
              <div className="flex gap-1">
                <button 
                  onClick={() => setCurrentIndex(prev => Math.max(0, prev - 1))} 
                  disabled={currentIndex === 0}
                  className="px-2 py-1 bg-gray-800 rounded disabled:opacity-30 hover:bg-gray-700 transition"
                >
                  ◀
                </button>
                <button 
                  onClick={() => setCurrentIndex(prev => Math.min(scenes.length - 1, prev + 1))} 
                  disabled={currentIndex === scenes.length - 1}
                  className="px-2 py-1 bg-gray-800 rounded disabled:opacity-30 hover:bg-gray-700 transition"
                >
                  ▶
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 우측 설정 및 장면 리스트 */}
        <div className="md:col-span-7 flex flex-col gap-4">
          <div className="bg-[#16181d] border border-gray-800 rounded-2xl p-4 shadow-lg flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold text-gray-400 mb-1">카테고리</label>
                <input 
                  type="text" 
                  value={inputCategory} 
                  onChange={(e) => setInputCategory(e.target.value)} 
                  className="w-full bg-[#0d0f12] border border-gray-700 rounded-xl p-2.5 text-xs font-bold text-white focus:outline-none focus:border-emerald-500" 
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-400 mb-1">재생 속도</label>
                <input 
                  type="text" 
                  value={selectSpeed} 
                  onChange={(e) => setSelectSpeed(e.target.value)} 
                  className="w-full bg-[#0d0f12] border border-gray-700 rounded-xl p-2.5 text-xs font-bold text-white focus:outline-none focus:border-emerald-500" 
                />
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-gray-400 mb-1">영상 제목</label>
              <input 
                type="text" 
                value={inputTitle} 
                onChange={(e) => setInputTitle(e.target.value)} 
                className="w-full bg-[#0d0f12] border border-gray-700 rounded-xl p-2.5 text-xs font-bold text-white focus:outline-none focus:border-emerald-500" 
              />
            </div>
          </div>

          {/* 장면 리스트 */}
          <div className="flex flex-col gap-3 max-h-[420px] overflow-y-auto pr-1">
            {scenes.map((scene, idx) => (
              <div 
                key={idx} 
                onClick={() => setCurrentIndex(idx)}
                className={`bg-[#16181d] border rounded-2xl p-3.5 flex items-start gap-3 cursor-pointer transition ${currentIndex === idx ? 'border-emerald-500 shadow-lg shadow-emerald-500/10' : 'border-gray-800 hover:border-gray-700'}`}
              >
                <div className="w-14 h-14 bg-gray-900 rounded-xl overflow-hidden shrink-0 border border-gray-800 flex items-center justify-center relative">
                  {scene.image_url ? (
                    <img 
                      src={scene.image_url} 
                      alt="thumb" 
                      className="w-full h-full object-cover" 
                      onLoad={() => handleImageLoaded(idx)}
                      onError={() => handleImageError(idx)}
                    />
                  ) : (
                    <span className="text-[9px] text-gray-500">...</span>
                  )}
                  {scene.is_loading && (
                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                      <div className="w-4 h-4 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-xs font-black text-emerald-400">장면 #{idx + 1}</span>
                    
                    <div className="flex gap-1.5">
                      <button 
                        onClick={(e) => { e.stopPropagation(); handlePlayVoice(idx); }}
                        className={`text-[10px] px-2 py-0.5 rounded font-bold transition ${scene.is_speaking ? 'bg-amber-500 text-black animate-pulse' : 'bg-cyan-500/20 hover:bg-cyan-500 text-cyan-300 hover:text-white'}`}
                      >
                        {scene.is_speaking ? "🔊 재생 중..." : "🎙️ AI 목소리"}
                      </button>

                      <button 
                        onClick={(e) => { e.stopPropagation(); handleRegenerateImage(idx); }}
                        disabled={scene.is_loading}
                        className="text-[10px] bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-white px-2 py-0.5 rounded font-bold transition disabled:opacity-40"
                      >
                        {scene.is_loading ? "생성중..." : "🎨 이미지 재생성"}
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-gray-300 font-medium line-clamp-2 whitespace-pre-wrap mb-2">{scene.text}</p>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-[#090a0d] border border-gray-800/80 rounded-lg px-2.5 py-1 flex items-center justify-between">
                      <span className="text-[9px] text-gray-400 font-bold">이미지 생성</span>
                      <span className="text-[10px] font-mono font-bold text-emerald-400">
                        {scene.is_loading ? "로딩중..." : scene.generation_time ? `${scene.generation_time}초` : "-"}
                      </span>
                    </div>

                    <div className="bg-[#090a0d] border border-gray-800/80 rounded-lg px-2.5 py-1 flex items-center justify-between">
                      <span className="text-[9px] text-gray-400 font-bold">음성 길이</span>
                      <span className="text-[10px] font-mono font-bold text-cyan-400">
                        {scene.is_speaking ? "재생중..." : scene.voice_duration ? `${scene.voice_duration}초` : "-"}
                      </span>
                    </div>
                  </div>

                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}