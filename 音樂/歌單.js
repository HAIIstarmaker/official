/* 背景音樂歌單。
   要加歌：把 mp3 放進這個「音樂」資料夾，再在下面照格式多加一行（file 要和檔名一模一樣）。
   直接點兩下開網頁時，瀏覽器不能自己讀資料夾，所以要寫在這裡。
   list 是歌單名稱：同一個歌單的歌會排在一起，播完一首接同歌單的下一首。玩家自己加的歌會在「我的歌」。 */
window.SM_MUSIC = [
  // 主題曲（有人聲的英文歌）
  { title: 'Small Lights, Far Away', file: 'Small Lights, Far Away.mp3', list: '主題曲' },
  { title: 'Stars Above', file: 'Stars Above.mp3', list: '主題曲' },
  { title: 'Where the Stars Fall', file: 'Where the Stars Fall.mp3', list: '主題曲' }, // 原檔名 Stars Above (1)
  // 純 BGM
  { title: 'City Lights & Coffee', file: 'City Lights & Coffee.mp3', list: '純 BGM' },
  { title: 'After Hours Piano', file: 'After Hours Piano.mp3', list: '純 BGM' },
  { title: 'Spotlight Encore', file: 'Spotlight Encore.mp3', list: '純 BGM' },
  // 韓劇虐戀
  { title: '가지 마', file: '가지 마.mp3', list: '韓劇虐戀' },
  { title: '머그컵 하나', file: '머그컵 하나.mp3', list: '韓劇虐戀' },
  { title: 'Your Cup By the Sink', file: 'Your Cup By the Sink.mp3', list: '韓劇虐戀' }
];
