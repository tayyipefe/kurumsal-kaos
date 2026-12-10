'use strict';
// Game content: characters, secret tasks, auction items, prize tables.
// Player-facing text is Turkish.

const CHARACTERS = [
  { id: 'stajyer', name: 'Stajyer', color: '#f2b705', desc: 'Her işe koşar, hiçbirini bitiremez.' },
  { id: 'muhasebe', name: 'Muhasebeci', color: '#2d7dd2', desc: 'Kuruşun hesabını sorar.' },
  { id: 'itci', name: "IT'ci", color: '#21a366', desc: 'Kapatıp açmayı denedin mi?' },
  { id: 'satisci', name: 'Satışçı', color: '#e4572e', desc: 'Sana bir şey satmadan gitmez.' },
  { id: 'ik', name: 'İK Uzmanı', color: '#9b5de5', desc: 'Her şeyi tutanağa geçirir.' },
  { id: 'guvenlik', name: 'Güvenlik', color: '#5c6b7a', desc: 'Kartsız kimse geçemez.' },
];

const HOST_NAME = 'Köpüklü';

// Placement prizes before the round multiplier, by player count.
const PRIZES = {
  1: [300],
  2: [300, 100],
  3: [300, 180, 80],
  4: [300, 200, 100, 50],
};

const BET_REWARD = 150;

// Secret task templates. `games` limits a task to some mini-games; `min` is the
// minimum player count; `rival` means the task names another player.
const TASKS = [
  { id: 'second', text: 'Bu turu tam olarak 2. sırada bitir.', reward: 200, min: 3 },
  { id: 'beat', text: '{rival} adlı rakibinden önde bitir.', reward: 150, rival: true },
  { id: 'sink', text: '{rival} bu turu son sırada bitirsin.', reward: 200, rival: true, min: 3 },
  { id: 'top2', text: 'Bu turu ilk ikide bitir.', reward: 100, min: 4 },
  { id: 'notlast', text: 'Bu turu son sırada bitirme.', reward: 120, min: 3 },
  { id: 'exact', text: 'Bir bardağı çizgiye tam denk getir (±3).', reward: 200, games: ['kahve'] },
  { id: 'boom', text: 'Bütçe patlasın! (Toplam istek bütçeyi aşsın.)', reward: 200, games: ['butce'] },
  { id: 'briber', text: 'Bu turda en az bir kişiye rüşvet ver.', reward: 120, games: ['butce'] },
  { id: 'pusher', text: 'Birini asansörden aşağı it.', reward: 150, games: ['asansor'] },
];

const OFFER = {
  id: 'offer_last',
  text: 'Bu turu SON sırada bitir, {reward}₺ senin. Kimse bilmeyecek.',
  reward: 250,
};

const ITEMS = [
  {
    id: 'yegen',
    name: 'Patronun Yeğeni Kartı',
    icon: '👔',
    desc: 'Finalde bir turda kimse sana kuyu kazamaz ve +2 basamak çıkarsın.',
  },
  {
    id: 'mesai',
    name: 'Fazla Mesai Kahvesi',
    icon: '☕',
    desc: 'Finalde bir turda hamlene ek +3 basamak.',
  },
  {
    id: 'dosya',
    name: 'Dedikodu Dosyası',
    icon: '📁',
    desc: 'Finalde bir turda seçtiğin rakibin hamlesi iptal olur.',
  },
];

const BRIBE_MESSAGES = ['Az iste!', 'Çok iste!', 'Bana iyilik yap.', 'Aramızda kalsın 🤫'];

// Shown once, in the first round that has secret tasks, so the twist is not a surprise.
const NEW_TASK_CARDS = [
  {
    icon: '🤫',
    title: 'YENİ: Gizli görev',
    text: 'Bundan sonra her bölümde telefonuna yalnızca senin gördüğün bir görev gelir. Başarırsan ek prim alırsın. Kimseye gösterme!',
  },
  {
    icon: '🤝',
    title: "YENİ: Köpüklü'nün teklifi",
    text: 'Parası en çok olana görev yerine gizli bir teklif gelir: bu bölümde bilerek kaybet, para senin. Kabul edip etmemek ona kalmış.',
  },
];

module.exports = {
  CHARACTERS,
  HOST_NAME,
  PRIZES,
  BET_REWARD,
  TASKS,
  OFFER,
  ITEMS,
  BRIBE_MESSAGES,
  NEW_TASK_CARDS,
};
