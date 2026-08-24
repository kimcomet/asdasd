const express = require('express');
const cors = require('cors');
const { YoutubeTranscript } = require('youtube-transcript');

const app = express();
app.use(cors());
app.use(express.json());

// 유튜브 URL에서 영상 ID를 추출하는 함수
function extractVideoId(url) {
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|shorts\/|watch\?v=|\&v=)([^#\&\?]*).*/;
  const match = url.match(regExp);
  return (match && match[2].length === 11) ? match[2] : null;
}

// 대본 추출 API 엔드포인트
app.post('/api/get-transcript', async (req, res) => {
  try {
    const { url } = req.body;
    const videoId = extractVideoId(url);

    if (!videoId) {
      return res.status(400).json({ error: '유효한 유튜브 URL이 아닙니다.' });
    }

    // 유튜브 자막 가져오기 (한국어 우선, 없으면 기본 언어 시도)
    const transcriptData = await YoutubeTranscript.fetchTranscript(videoId, { lang: 'ko' })
      .catch(() => YoutubeTranscript.fetchTranscript(videoId));

    // 자막 텍스트들을 하나의 긴 문자열로 합치기
    const fullText = transcriptData.map(item => item.text).join(' ');

    res.json({ success: true, text: fullText });
  } catch (error) {
    console.error('자막 추출 에러:', error);
    res.status(500).json({ success: false, error: '해당 영상에서 자막을 가져올 수 없습니다. 자막이 꺼져있거나 지원되지 않는 영상일 수 있습니다.' });
  }
});

const PORT = 5000;
app.listen(PORT, () => {
  console.log(`백엔드 서버가 http://localhost:${PORT} 에서 실행 중입니다.`);
});