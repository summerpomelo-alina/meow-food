/* =========================================================
   喵食口袋 — 分類插畫
   跟四隻貓的插畫同一套畫法：粉嫩平塗＋深棕描邊。
   每張都是 64×64 的 SVG，清單縮圖用。
   ========================================================= */
'use strict';
(() => {
  const C = {
    ink: '#5B4B42', paper: '#FFFDF8', cream: '#F7EBD9', toast: '#E7B98A', coffee: '#C9915F',
    yolk: '#F3C062', butter: '#F3D58A', pink: '#F2C9C2', rose: '#E3A39B', red: '#E58F7E',
    blue: '#A8C2E3', leaf: '#B9CB9F', olive: '#8FA36F', stone: '#A49B95', bamboo: '#E0C29A',
    tea: '#EAD3B5', metal: '#D9CFC6', brown: '#9C7357', nori: '#5E6B5A', teal: '#A9C9C0',
  };
  const wrap = inner => `<svg class="food-art" viewBox="0 0 64 64" aria-hidden="true">` +
    `<g fill="none" stroke="${C.ink}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</g></svg>`;
  const soft = `stroke-opacity=".45" stroke-width="1.5"`;

  const ART = {
    早午餐: `
      <ellipse cx="32" cy="40" rx="27" ry="16" fill="${C.paper}"/>
      <ellipse cx="32" cy="40" rx="20" ry="11" ${soft}/>
      <path d="M12 46V31c-3-1-4-4-3-6.5c1.5-4 6-6 10.5-5c4.5-1 9 1 10.5 5c1 2.5 0 5.5-3 6.5V46Z" fill="${C.toast}"/>
      <path d="M15 43.5V30" ${soft}/>
      <rect x="17" y="29" width="7" height="5" rx="1.2" fill="${C.butter}"/>
      <path d="M33 39c0-6 5-9 10-8c5-1 11 2 11 7c0 5-4 8-9.5 8c-5.5 1-11.5-1-11.5-7Z" fill="${C.paper}"/>
      <circle cx="44" cy="38.5" r="4.6" fill="${C.yolk}"/>
      <path d="M42.3 36.6c.6-.6 1.4-.9 2.2-.9" stroke="${C.paper}" stroke-width="1.4"/>`,

    咖啡廳: `
      <path d="M25 19c-2-3 2-4 0-7M33 19c-2-3 2-4 0-7" stroke-opacity=".55"/>
      <ellipse cx="31" cy="51" rx="23" ry="6" fill="${C.paper}"/>
      <path d="M45 31c6-1.5 9.5 1.5 8.5 5.5c-1 4-5 5.5-8.5 4.5"/>
      <path d="M15 27h30v9c0 9-6 14.5-15 14.5S15 45 15 36Z" fill="${C.blue}"/>
      <ellipse cx="30" cy="27" rx="15" ry="3.8" fill="${C.coffee}"/>
      <path d="M30 29.6c-3.2-1.9-4.2-3-2.6-4c1-.7 2-.3 2.6.5c.6-.8 1.6-1.2 2.6-.5c1.6 1-.6 2.1-2.6 4Z" fill="${C.paper}" stroke="none"/>
      <path d="M19 40c1 4 4 7 8 8" stroke="${C.paper}" stroke-opacity=".8" stroke-width="1.6"/>`,

    甜點: `
      <path d="M24 38L54 26V42L24 54Z" fill="${C.butter}"/>
      <path d="M10 30L24 38V54L10 46Z" fill="${C.cream}"/>
      <path d="M25 46.5L53 35M11 38.3L23 45.3" stroke="${C.red}" stroke-width="3"/>
      <path d="M10 30L40 18L54 26L24 38Z" fill="${C.paper}"/>
      <path d="M33 23c0-4.5 3-7.5 6-7.5s6 3 6 7.5c0 3-3 5-6 5s-6-2-6-5Z" fill="${C.red}"/>
      <path d="M35.5 16l3.5 2.2l3.5-2.2" fill="${C.leaf}"/>
      <path d="M37 21.5h.01M41 21.5h.01M39 24.5h.01" stroke="${C.paper}" stroke-width="1.6"/>`,

    西式: `
      <ellipse cx="28" cy="41" rx="23" ry="14" fill="${C.paper}"/>
      <path d="M12 41c0-8 7-13.5 16-13.5s16 5.5 16 13.5c-4 3-10 4-16 4s-12-1-16-4Z" fill="${C.butter}"/>
      <path d="M17 38c3-4 10-5 14-2M21 42c4-3 11-3 15 0M25 33c3-2 8-2 10 0" stroke="#C49A55" stroke-width="1.5"/>
      <circle cx="24" cy="35.5" r="2.8" fill="${C.red}"/>
      <circle cx="35" cy="38.5" r="2.8" fill="${C.red}"/>
      <path d="M30 30c2-3 5.5-3.5 7.5-2c-1 3-4.5 4-7.5 2Z" fill="${C.olive}"/>
      <path d="M56 13v38M53 13v7c0 3 6 3 6 0v-7"/>`,

    日式: `
      <ellipse cx="32" cy="55" rx="22" ry="3.5" fill="${C.cream}" stroke-opacity=".5"/>
      <path d="M32 11c4 0 7.5 4 11.5 11c5 9 9 16 9 21.5c0 6.5-6.5 9.5-20.5 9.5s-20.5-3-20.5-9.5c0-5.5 4-12.5 9-21.5c4-7 7.5-11 11.5-11Z" fill="${C.paper}"/>
      <path d="M23.5 38h17v15h-17Z" fill="${C.nori}"/>
      <path d="M27 24.5h.01M35 27h.01M30.5 30.5h.01M38.5 33h.01" stroke-width="2.4"/>`,

    韓式: `
      <circle cx="32" cy="32" r="25" fill="${C.stone}"/>
      <circle cx="32" cy="32" r="20" fill="${C.paper}"/>
      <path d="M24 16.5c3 4 5 7 6 10M28 15.5c2.5 4 4 7 4.5 10.5M34 15.5c0 4-.3 7-1 10.5" stroke="#E9A06B" stroke-width="2.6"/>
      <path d="M45 21c-3 3-5 6-6 9.5c3-.5 6.5-1.5 9.5-3.5c.5-2.5-1-4.5-3.5-6Z" fill="${C.olive}"/>
      <path d="M47 38c-3.5-1-7-1-10 .5c1 3.5 4 6.5 7.5 7.5c2-2.5 3-5 2.5-8Z" fill="${C.brown}"/>
      <path d="M22 46c2-3 5-5 9-5.5M18.5 42c3-2.5 6.5-3.5 10-3.5M24 49.5c2-2 4.5-3.5 8-4" stroke="#D9B65E" stroke-width="2.2"/>
      <path d="M16 30c1.5-4 5-6.5 9-6.5c0 3.5-3 6.5-9 6.5Z" fill="${C.red}"/>
      <path d="M26 33c0-4 3-6.5 6.5-6.5S39 29 39 33s-3 6.5-6.5 6.5S26 37 26 33Z" fill="${C.paper}"/>
      <circle cx="32.5" cy="33" r="3.4" fill="${C.yolk}"/>`,

    中式: `
      <path d="M24 19c-2-3 2-4 0-7M32 17c-2-3 2-4 0-7M40 19c-2-3 2-4 0-7" stroke-opacity=".55"/>
      <path d="M11 36c0-6.5 3.5-11 8-11s8 4.5 8 11Z" fill="${C.paper}"/>
      <path d="M37 36c0-6.5 3.5-11 8-11s8 4.5 8 11Z" fill="${C.paper}"/>
      <path d="M24 36c0-7.5 3.5-12.5 8-12.5S40 28.5 40 36Z" fill="${C.paper}"/>
      <path d="M19 25.5l-2.5 5M19 25.5l2.5 5M32 24l-2.8 6M32 24l2.8 6M32 24v7M45 25.5l-2.5 5M45 25.5l2.5 5" stroke-width="1.5"/>
      <path d="M7 36h50v14c0 2.5-2 4.5-4.5 4.5h-41C9 54.5 7 52.5 7 50Z" fill="${C.bamboo}"/>
      <path d="M7 41.5h50M7 47h50" ${soft}/>`,

    台式小吃: `
      <path d="M33.5 3l4.5 1l-2 11l-4.5-.6Z" fill="${C.red}"/>
      <path d="M18 23h28l-4 30.5c-.2 1.5-1.2 2.5-2.7 2.5H24.7c-1.5 0-2.5-1-2.7-2.5Z" fill="${C.tea}"/>
      <path d="M16 23h32c0-6-7-9.5-16-9.5S16 17 16 23Z" fill="${C.paper}"/>
      <path d="M19.8 31h24.4" ${soft}/>
      <g fill="${C.ink}" stroke="none">
        <circle cx="26" cy="50" r="2.6"/><circle cx="32" cy="51.5" r="2.6"/><circle cx="38" cy="50" r="2.6"/>
        <circle cx="29" cy="45.5" r="2.6"/><circle cx="35" cy="46" r="2.6"/><circle cx="24.5" cy="44.8" r="2.4"/><circle cx="40" cy="44.8" r="2.4"/>
      </g>`,

    火鍋: `
      <path d="M22 16c-2-3 2-4 0-7M32 14c-2-3 2-4 0-7M42 16c-2-3 2-4 0-7" stroke-opacity=".55"/>
      <path d="M8 33h-3.5v6H8M56 33h3.5v6H56"/>
      <path d="M8 30h48v12c0 7-6 12.5-13 12.5H21C14 54.5 8 49 8 42Z" fill="${C.metal}"/>
      <ellipse cx="32" cy="30" rx="24" ry="5.5" fill="${C.red}"/>
      <path d="M15 25.5l6.5-1.5l1.5 5.5l-6.5 1.5Z" fill="${C.paper}"/>
      <path d="M36 27c1-4 6-6 10-4.5c-1 4-5.5 6-10 4.5Z" fill="${C.leaf}"/>
      <circle cx="29" cy="28.5" r="3.4" fill="${C.toast}"/>
      <path d="M12 42h40" ${soft}/>`,

    燒肉: `
      <circle cx="32" cy="32" r="25" fill="#7A6E66"/>
      <circle cx="32" cy="32" r="21" fill="${C.stone}"/>
      <path d="M14.8 20H49.2M11.9 26H52.1M11 32H53M11.9 38H52.1M14.8 44H49.2" stroke-opacity=".4" stroke-width="1.5"/>
      <path d="M16 24c4-4 13-4.5 17-1c2 2 0 6.5-3.5 7c-4.5.8-10.5.5-13-1.5c-1.5-1.3-1.8-3-.5-4.5Z" fill="${C.rose}"/>
      <path d="M19 25.5c3-1.5 8-1.5 11 0" stroke="${C.paper}" stroke-width="1.6"/>
      <path d="M31 36c4-4 13-4.5 17-1c2 2 0 6.5-3.5 7c-4.5.8-10.5.5-13-1.5c-1.5-1.3-1.8-3-.5-4.5Z" fill="${C.rose}"/>
      <path d="M34 37.5c3-1.5 8-1.5 11 0" stroke="${C.paper}" stroke-width="1.6"/>
      <circle cx="22" cy="42" r="5" fill="${C.leaf}"/>
      <circle cx="22" cy="42" r="2" fill="${C.paper}"/>
      <path d="M41 19.5c0-2 2-3.5 4-3.5s4 1.5 4 3.5Z M44 19.5v4h2v-4" fill="${C.toast}"/>`,

    東南亞: `
      <path d="M40 5L31 30M47 7L36 30" stroke="${C.brown}" stroke-width="2.4"/>
      <path d="M34 16c-2 3 2 5 0 8s2 5 0 7M37 16c-2 3 2 5 0 8s2 5 0 7" stroke="#D9B65E" stroke-width="1.8"/>
      <path d="M8 30h48c0 13-10 22-24 22S8 43 8 30Z" fill="${C.teal}"/>
      <path d="M13 38h38" stroke="${C.paper}" stroke-width="1.6" stroke-dasharray="2 4"/>
      <path d="M26 52.5h12v3H26Z" fill="${C.teal}"/>
      <path d="M8 30a8.5 8.5 0 0 1 17 0Z" fill="${C.leaf}"/>
      <path d="M16.5 30v-6.5M16.5 30l-5.5-3.5M16.5 30l5.5-3.5" ${soft}/>
      <path d="M44 29c1-3 4.5-5 8-4.5c-1 3-4 5-8 4.5Z" fill="${C.olive}"/>
      <path d="M27 28.5c2-1 4-1 5.5.5" stroke="${C.red}" stroke-width="2.4"/>`,

    素食: `
      <path d="M27 55l2-17h7l2 17Z" fill="${C.leaf}"/>
      <path d="M30.5 42v9" ${soft}/>
      <circle cx="23" cy="31" r="8.5" fill="${C.olive}"/>
      <circle cx="42" cy="31" r="8.5" fill="${C.olive}"/>
      <circle cx="32.5" cy="23" r="10" fill="${C.olive}"/>
      <circle cx="32.5" cy="35" r="7.5" fill="${C.olive}"/>
      <path d="M28 21h.01M36 19.5h.01M21 30h.01M44 29h.01M33 33h.01" stroke="${C.paper}" stroke-width="2.2"/>
      <path d="M26 54c-6 0-12-3-14-9c6-1 12 2 14 9ZM26 54c-4-2-8-5-11-8" fill="${C.leaf}"/>`,

    酒吧: `
      <path d="M13 17h38c0 10.5-8.5 17-19 17S13 27.5 13 17Z" fill="${C.pink}"/>
      <path d="M17 21c2 5 7 8 12 8.5" stroke="${C.paper}" stroke-opacity=".8" stroke-width="1.6"/>
      <path d="M32 34v16"/>
      <ellipse cx="32" cy="52" rx="11" ry="3" fill="${C.paper}"/>
      <circle cx="49" cy="16" r="7" fill="${C.butter}"/>
      <circle cx="49" cy="16" r="4.3" ${soft}/>
      <path d="M49 11.7v8.6M44.7 16h8.6" ${soft}/>`,

    其他: `
      <ellipse cx="32" cy="41" rx="27" ry="15" fill="${C.paper}"/>
      <ellipse cx="32" cy="41" rx="20" ry="10.5" ${soft}/>
      <path d="M12 39c7-9 23-10 33-2.5l8-6.5c-1.2 4.5-1.2 9 0 13.5l-8-6.5c-10 7.5-26 6.5-33-2Z" fill="${C.blue}"/>
      <circle cx="19.5" cy="37.5" r="1.5" fill="${C.ink}" stroke="none"/>
      <path d="M26 33.5c1.8 2 1.8 5 0 7M30.5 33.5c1.8 2 1.8 5 0 7M35 34c1.8 2 1.8 4.5 0 6.5"/>`,
  };

  // 自訂標籤用關鍵字找最接近的插畫，找不到就用盤子上的小魚
  const KEYWORDS = [
    [/麵|河粉|米粉|粿條/, '東南亞'], // 湯麵類都用那碗麵
    [/咖啡|拿鐵|茶屋|茶館/, '咖啡廳'], [/蛋糕|甜|冰|布丁|鬆餅|麵包|烘焙|可頌|豆花/, '甜點'],
    [/拉麵|壽司|丼|定食|居酒屋|烏龍|日料/, '日式'], [/韓|炸雞|部隊/, '韓式'], [/鍋|麻辣/, '火鍋'],
    [/燒肉|烤肉|串燒|燒烤|牛排/, '燒肉'], [/酒|調酒|啤/, '酒吧'], [/泰|越|南洋|印度|咖哩/, '東南亞'],
    [/素|蔬|沙拉/, '素食'], [/義大利|披薩|漢堡|西餐|法式/, '西式'], [/早午|早餐|吐司|蛋餅/, '早午餐'],
    [/珍奶|手搖|飲料|小吃|夜市|滷|便當|炒飯/, '台式小吃'], [/港式|點心|餃|包子|川|粵|麵/, '中式'],
  ];
  function artKey(cat) {
    if (ART[cat]) return cat;
    const hit = KEYWORDS.find(([re]) => re.test(cat || ''));
    return hit ? hit[1] : '其他';
  }
  window.foodArt = cat => wrap(ART[artKey(cat)]);
  window.FOOD_ART_KEYS = Object.keys(ART);
})();
