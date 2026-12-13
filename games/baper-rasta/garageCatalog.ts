import type { GarageCategoryDef } from './garageProfile';

export const BAPER_GARAGE_CATEGORIES: GarageCategoryDef[] = [
  {
    id: 'vehicles',
    label: 'গাড়ি',
    slots: [],
  },
  {
    id: 'auto',
    label: 'অটো সাজান',
    slots: [
      {
        slot: 'board',
        label: 'পিছনের বোর্ড',
        options: [
          { value: 'classic_dhaka', label: 'ঢাকা ক্লাসিক', cost: 0 },
          { value: 'baper_rasta', label: 'বাপের রাস্তা', cost: 80 },
          { value: 'mama_express', label: 'মামা এক্সপ্রেস', cost: 120 },
          { value: 'gold_vip', label: 'সোনালী VIP', cost: 220 },
          { value: 'custom', label: 'নিজের নাম লিখুন', cost: 150, desc: 'অটোর বোর্ডে নিজের টেক্সট' },
        ],
      },
      {
        slot: 'hoodArt',
        label: 'হুড আর্ট',
        options: [
          { value: 'lal_ful', label: 'লাল ফুল (ডিফল্ট)', cost: 0 },
          { value: 'moyur', label: 'ময়ূর', cost: 140 },
          { value: 'nodi_nouka', label: 'নদী আর নৌকা', cost: 180 },
          { value: 'urojahaj', label: 'উড়োজাহাজ', cost: 240 },
          { value: 'sundarban_bagh', label: 'সুন্দরবনের বাঘ', cost: 340 },
        ],
      },
      {
        slot: 'hood',
        label: 'বডির রঙ',
        options: [
          { value: 'teal_dhaka', label: 'ঢাকা টিল', cost: 0 },
          { value: 'red_classic', label: 'লাল রিকশা', cost: 60 },
          { value: 'yellow_taxi', label: 'হলুদ ট্যাক্সি', cost: 90 },
          { value: 'royal_purple', label: 'রয়্যাল পার্পল', cost: 140 },
        ],
      },
      {
        slot: 'lights',
        label: 'এলইডি বাতি',
        options: [
          { value: 'four_color', label: 'চার রঙ', cost: 0 },
          { value: 'biye_bari', label: 'বিয়েবাড়ি ঝিলিক', cost: 180 },
          { value: 'rainbow', label: 'রংধনু LED', cost: 220 },
          { value: 'lal_sobuj', label: 'লাল-সবুজ', cost: 160 },
        ],
      },
      {
        slot: 'sticker',
        label: 'স্টিকার',
        options: [
          { value: 'none', label: 'স্টিকার নেই', cost: 0 },
          { value: 'press', label: 'প্রেস (PRESS)', cost: 110 },
          { value: 'doctor', label: 'ডাক্তার', cost: 130 },
          { value: 'applied_plate', label: 'নম্বর প্লেট আবেদনকৃত', cost: 95 },
          { value: 'ma_er_doa', label: 'মায়ের দোয়া', cost: 65 },
          { value: 'brake_nai', label: 'ব্রেক নাই!', cost: 85 },
        ],
      },
      {
        slot: 'jhalor',
        label: 'ঝালর',
        options: [
          { value: 'none', label: 'ঝালর নেই', cost: 0 },
          { value: 'red_gold', label: 'লাল-সোনালী ঝালর', cost: 70 },
          { value: 'emerald', label: 'সবুজ ঝালর', cost: 85 },
          { value: 'rainbow', label: 'রংধনু ঝালর', cost: 140 },
        ],
      },
    ],
  },
  {
    id: 'parts',
    label: 'ব্যাটারি ও টায়ার',
    slots: [
      {
        slot: 'battery',
        label: 'ব্যাটারি ও মোটর কিট',
        options: [
          { value: 'four_battery', label: 'চার ব্যাটারি (স্টক)', cost: 0, desc: '১.০× স্পিড ও চার্জ' },
          { value: 'five_battery', label: 'পাঁচ নম্বর ব্যাটারি', cost: 220, desc: '১.২৫× ক্যাপাসিটি · +৫% স্পিড' },
          { value: 'lithium', label: 'লিথিয়াম পাওয়ার কিট', cost: 450, desc: 'সর্বোচ্চ স্পিড ও ২× দ্রুত চার্জ' },
        ],
      },
      {
        slot: 'tires',
        label: 'টায়ার',
        options: [
          { value: 'stock', label: 'সাধারণ টায়ার', cost: 0, desc: 'স্ট্যান্ডার্ড গ্রিপ' },
          { value: 'grip_master', label: 'গ্রিপ মাস্টার (+১৫%)', cost: 150, desc: 'স্মুথ টার্ন ও গতি' },
          { value: 'racing_slick', label: 'রেসিং টায়ার (+২৮%)', cost: 340, desc: 'সর্বোচ্চ টপ স্পিড' },
        ],
      },
    ],
  },
  {
    id: 'mama',
    label: 'মামা সাজ',
    slots: [
      {
        slot: 'head',
        label: 'মাথা',
        options: [
          { value: 'classic', label: 'দেশি চুল', cost: 0 },
          { value: 'cap', label: 'লাল টুপি', cost: 60 },
          { value: 'bandana', label: 'ফিতা বাঁধা', cost: 90 },
          { value: 'bald', label: 'চকচকে টাক', cost: 70 },
        ],
      },
      {
        slot: 'eyes',
        label: 'চোখ',
        options: [
          { value: 'normal', label: 'সাধারণ চোখ', cost: 0 },
          { value: 'sunglass', label: 'কালো চশমা', cost: 80 },
          { value: 'round', label: 'গোল চশমা', cost: 110 },
          { value: 'fire', label: 'আগুন চোখ', cost: 190 },
        ],
      },
      {
        slot: 'gamcha',
        label: 'গামছা',
        options: [
          { value: 'red_check', label: 'লাল গামছা', cost: 0 },
          { value: 'green_check', label: 'সবুজ গামছা', cost: 55 },
          { value: 'gold', label: 'সোনালী গামছা', cost: 120 },
          { value: 'none', label: 'গামছা ছাড়া', cost: 0 },
        ],
      },
      {
        slot: 'lungi',
        label: 'লুঙ্গি',
        options: [
          { value: 'blue_check', label: 'নীল চেক লুঙ্গি', cost: 0 },
          { value: 'red_check', label: 'লাল চেক লুঙ্গি', cost: 60 },
          { value: 'green_check', label: 'সবুজ লুঙ্গি', cost: 70 },
          { value: 'gold_silk', label: 'সিল্ক লুঙ্গি', cost: 145 },
        ],
      },
      {
        slot: 'shirt',
        label: 'শার্ট',
        options: [
          { value: 'white_genji', label: 'সাদা গেঞ্জি', cost: 0 },
          { value: 'striped', label: 'ডোরাকাটা শার্ট', cost: 65 },
          { value: 'panjabi', label: 'পাঞ্জাবি', cost: 115 },
          { value: 'neon_jersey', label: 'নিয়ন জার্সি', cost: 165 },
        ],
      },
    ],
  },
  {
    id: 'extra',
    label: 'বাড়তি',
    slots: [
      {
        slot: 'roofGoat',
        label: 'ছাদে শিক্ষিত ছাগল',
        options: [
          { value: 'none', label: 'নেই', cost: 0 },
          { value: 'educated_goat', label: 'শিক্ষিত ছাগল', cost: 260, desc: 'চশমা+টুপি পরে ছাদে বসে' },
        ],
      },
      {
        slot: 'rearTail',
        label: 'পেছনে লেজ',
        options: [
          { value: 'none', label: 'নেই', cost: 0 },
          { value: 'tiger_tail', label: 'বাঘের লেজ', cost: 110 },
          { value: 'peacock_plume', label: 'ময়ূর পালক', cost: 170 },
        ],
      },
      {
        slot: 'extraHorn',
        label: 'হর্ন',
        options: [
          { value: 'classic', label: 'টুন-টুন হর্ন', cost: 0 },
          { value: 'bus_airhorn', label: 'বাসের এয়ার হর্ন', cost: 130 },
          { value: 'musical_dhaka', label: 'মিউজিক্যাল হর্ন', cost: 190 },
        ],
      },
    ],
  },
  {
    id: 'handle',
    label: 'হ্যান্ডেল',
    slots: [
      {
        slot: 'mirror',
        label: 'আয়না',
        options: [
          { value: 'none', label: 'আয়না নেই', cost: 0 },
          { value: 'round_chrome', label: 'গোল ক্রোম আয়না', cost: 60 },
          { value: 'sport_twin', label: 'স্পোর্টস ডাবল আয়না', cost: 130 },
        ],
      },
      {
        slot: 'meter',
        label: 'মিটার',
        options: [
          { value: 'none', label: 'মিটার নেই', cost: 0 },
          { value: 'analog_meter', label: 'কাঁটা মিটার', cost: 70 },
          { value: 'digital_meter', label: 'ডিজিটাল মিটার', cost: 140 },
        ],
      },
      {
        slot: 'flag',
        label: 'পতাকা',
        options: [
          { value: 'none', label: 'পতাকা নেই', cost: 0 },
          { value: 'bd_flag', label: 'লাল-সবুজ পতাকা', cost: 50 },
          { value: 'victory_flag', label: 'বিজয় পতাকা', cost: 120 },
        ],
      },
      {
        slot: 'display',
        label: 'ডিসপ্লে',
        options: [
          { value: 'broken', label: 'ভাঙা ডিসপ্লে (ডিফল্ট)', cost: 0 },
          { value: 'patched', label: 'টেপ মারা ডিসপ্লে', cost: 70 },
          { value: 'hd_lcd', label: 'নতুন HD ডিসপ্লে', cost: 175 },
        ],
      },
    ],
  },
];
