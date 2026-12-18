const quizEditions = [{
  number: 1,
  title: '單路練習',
  date: '2026-11-18',
  road: '/art/road-56.png',
  roadAlt: '答題用的第 56 局路單',
  summary: '第 57 局和，第 58、59 局開閒，第 60 局開莊。',
  rounds: [
    {
      context: '第 56 局後，略過和局，回看下一個分出莊閒的結果。',
      answer: 'player',
      deck: [['K','♠'],['A','♠'],['K','♥'],['2','♠'],['4','♣'],['J','♦']],
      explanation: '第 57 局是和，第 58 局開閒。'
    },
    {
      context: '第 58、59 局都開閒。回看這段紀錄，第 60 局開莊還是開閒？',
      answer: 'banker',
      deck: [['J','♦'],['J','♥'],['7','♠'],['10','♣'],['9','♣']],
      explanation: '第 60 局開莊。'
    }
  ]
}, {
  number: 2,
  title: '單路練習',
  road: '/art/road-60.png',
  roadAlt: '第 60 局路單',
  date: '2026-11-18',
  summary: '第一局閒 7、莊 9，第二局閒 3、莊 4。',
  rounds: [
    {
      context: '選好籌碼與下注區，確認後翻開這局的牌。',
      answer: 'banker',
      deck: [['J','♦'],['J','♥'],['7','♠'],['10','♣'],['9','♣']],
      explanation: '閒家 7 點停牌，莊家 0 點補到 9 點。'
    },
    {
      context: '這局兩邊都可能補牌，確認下注後看看結果。',
      answer: 'banker',
      deck: [['K','♠'],['A','♠'],['K','♥'],['3','♠'],['3','♣'],['J','♦']],
      explanation: '閒補 3♣ 成 3 點，莊補 J♦ 後維持 4 點。'
    }
  ]
}];
