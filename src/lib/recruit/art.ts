/**
 * The pictures of a ticked presentation (./ticks.ts): people cut from paper, drawn in code for Advisor Recruit
 * (owner, 2026-12-26: "กราฟิกเกี่ยวกับคนหรือว่าการทำงาน ... ไม่ดูเป็นทางการเกินไป").
 *
 * Every drawing is a string of SVG made from the numbers below and nothing else: no name, answer or any other
 * word somebody typed ever goes in, which is what lets ui/Art.tsx put it on the page as it is.
 */
const K = {ink:"#2b2f42",navy:"#1d3a66",blue:"#8fb3e3",sky:"#dce9f8",sand:"#c6bc99",cream:"#f4eedd",green:"#2f9485",mint:"#d9f0e9",coral:"#ea8c73",blush:"#fbe3da",sun:"#f3c45a",lemon:"#fcf0cd",white:"#fff",wood:"#c99a6b",grey:"#c5cfdb",skin:"#f6d0b3",tan:"#e2ab85",black:"#2b2a33",brown:"#6a4330",silver:"#b9bcc4"};

const el = (d: string, f: string, x = "") => `<path d="${d}" fill="${f}" ${x}/>`;
const ln = (d: string, c: string, w = 3) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const ci = (x: number, y: number, r: number, f: string, e = "") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${e}/>`;
const bx = (x: number, y: number, w: number, h: number, r: number, f: string, e = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" ${e}/>`;
const at = (x: number, y: number, s: number, c: string) => `<g transform="translate(${x} ${y}) scale(${s})">${c}</g>`;

// ---- one person ----
type Hair = "short" | "side" | "long" | "bob" | "bun" | "curly" | "bald";
/** where a hand is, and how far the elbow is pushed out from the middle; 0 for an arm that is not seen */
type Hand = [x: number, y: number, outX?: number, outY?: number] | 0;
interface Person {
  x?: number; y?: number; s?: number;
  hair?: Hair; hc?: string; /** skin */ sk?: string; /** clothes */ c?: string;
  m?: keyof typeof MOUTH; l?: Hand; r?: Hand;
  legs?: "stand" | "walk"; gl?: boolean; tie?: string; front?: string; hat?: string; tilt?: number;
}

const BACK_HAIR: Partial<Record<Hair, (c: string) => string>> = {
  long:(c: string) => el("M-22 -66Q-24 -90 0 -90Q24 -90 22 -66L25 -34Q12 -28 0 -30Q-12 -28 -25 -34Z",c),
  bob:(c: string) => el("M-23 -66Q-24 -89 0 -89Q24 -89 23 -66L24 -48Q12 -42 0 -44Q-12 -42 -24 -48Z",c),
  bun:(c: string) => ci(0,-90,9,c),
  curly:(c: string) => [[-18,-72],[-14,-84],[0,-90],[14,-84],[18,-72],[-21,-60],[21,-60]].map(([x, y]) => ci(x,y,10,c)).join(""),
};
const FRONT_HAIR: Partial<Record<Hair, (c: string) => string>> = {
  short:(c: string) => el("M-21 -62Q-24 -86 0 -86Q24 -86 21 -62Q17 -72 8 -74Q-6 -72 -14 -75Q-20 -71 -21 -62Z",c),
  side:(c: string) => el("M-21 -60Q-25 -88 2 -87Q25 -85 21 -62Q18 -72 12 -76Q-4 -66 -17 -70Q-20 -66 -21 -60Z",c),
  long:(c: string) => el("M-21 -58Q-23 -84 0 -84Q23 -84 21 -58Q16 -72 2 -77Q-14 -72 -21 -58Z",c),
  bald:(c: string) => el("M-21 -58Q-23 -70 -18 -74Q-17 -66 -21 -58ZM21 -58Q23 -70 18 -74Q17 -66 21 -58Z",c),
};
const MOUTH = {
  smile:ln("M-6 -53Q0 -47 6 -53",K.ink,2),
  grin:el("M-7 -54Q0 -43 7 -54Z","#a8433a"),
  flat:ln("M-5 -51H5",K.ink,2),
  worry:ln("M-5 -49Q0 -53 5 -49",K.ink,2)+ln("M-12 -69L-6 -71M12 -69L6 -71",K.ink,1.8),
  hmm:ln("M-4 -50Q1 -53 5 -51",K.ink,2)+ln("M5 -72L12 -70M-12 -69H-6",K.ink,1.8),
};

const arm = (side: 1 | -1, h: Hand, c: string, sk: string) => {
  if (!h) return "";
  const x = side * 15;
  const y = -33;
  const d = `M${x} ${y}Q${(x + h[0]) / 2 + side * (h[2] ?? 7)} ${(y + h[1]) / 2 + (h[3] ?? 7)} ${h[0]} ${h[1]}`;
  // a faint edge first, so an arm across the body still reads as an arm
  return `<g opacity=".16">${ln(d, K.ink, 12.5)}</g>` + ln(d, c, 10) + ci(h[0], h[1], 5.6, sk);
};

const LEGS = {
  stand: (c: string) => ln("M-8 -2V32M8 -2V32", c, 12) + el("M-17 38Q-16 31 -8 31Q-2 31 -2 38ZM2 38Q2 31 8 31Q16 31 17 38Z", K.ink),
  walk: (c: string) => ln("M-5 -2L-15 31M6 -2L15 28", c, 12) + el("M-24 37Q-22 31 -14 31Q-8 31 -8 37ZM8 34Q10 27 17 27Q23 28 24 34Z", K.ink),
};

/** feet at y (or the seat, sitting), a head and shoulders about 90 tall */
function P(o: Person): string {
  const { x = 0, y = 0, s = 1, hair = "short", hc = K.black, sk = K.skin, c = K.blue, m = "smile", l = [-21, -6], r = [21, -6], legs, gl, tie, front = "", hat = "", tilt = 0 } = o;
  const turn = (inside: string) => `<g transform="rotate(${tilt} 0 -40)">${inside}</g>`;
  const blush = 'opacity=".6"';
  return at(x, y, s,
    (legs ? LEGS[legs](K.navy) : "")
    + turn(BACK_HAIR[hair]?.(hc) ?? "")
    + el("M-19 2Q-22 -40 -8 -41H8Q22 -40 19 2Q0 6 -19 2Z", c) + el("M-6 -44H6V-38Q0 -33 -6 -38Z", sk)
    + (tie ? el("M-3 -36H3L5 -14L0 -9L-5 -14Z", tie) : "")
    + turn(ci(-20, -61, 4, sk) + ci(20, -61, 4, sk) + ci(0, -62, 20, sk) + (FRONT_HAIR[hair] ?? FRONT_HAIR.long!)(hc)
      + ci(-7, -61, 2.2, K.ink) + ci(7, -61, 2.2, K.ink) + ci(-12, -54, 3.6, "#f2a48f", blush) + ci(12, -54, 3.6, "#f2a48f", blush) + MOUTH[m]
      + (gl ? ln("M-13 -61a6 6 0 1 0 12 0a6 6 0 1 0 -12 0M1 -61a6 6 0 1 0 12 0a6 6 0 1 0 -12 0", K.ink, 1.6) : "") + hat)
    + arm(-1, l, c, sk) + arm(1, r, c, sk) + front);
}

// ---- what they use ----
const T = {
  lap: (x: number, y: number, s = 1): string => at(x,y,s,el("M-17 -22H17Q19 -22 19 -20L18 0H-18L-19 -20Q-19 -22 -17 -22Z",K.grey)+ci(0,-11,2.6,K.white)+bx(-23,-1,46,4,2,"#9fb0c3")),
  desk: (x: number, y: number, w = 120, c: string = K.wood): string => bx(x-w/2,y,w,6,3,c)+ln(`M${x-w/2+10} ${y+6}V${y+40}M${x+w/2-10} ${y+6}V${y+40}`,c,5),
  cup: (x: number, y: number, s = 1): string => at(x,y,s,el("M-7 -12H7L5 0H-5Z",K.coral)+ln("M7 -9Q13 -8 6 -3",K.coral,2.4)+ln("M-2 -17Q0 -20 -2 -23M3 -17Q5 -20 3 -23",K.grey,1.6)),
  bub: (x: number, y: number, s: number, c: string, i = "", f = 1): string => at(x,y,s,el(`M-20 -14Q-20 -22 -12 -22H12Q20 -22 20 -14V-4Q20 4 12 4H${f>0?-4:12}L${f>0?-11:11} 12L${f>0?-12:4} 4H-12Q-20 4 -20 -4Z`,c)+i),
  dots: (c: string): string => ci(-8,-9,2.4,c)+ci(0,-9,2.4,c)+ci(8,-9,2.4,c),
  q: (c: string): string => ln("M-4 -13Q-3 -18 1 -17Q6 -15 3 -10Q0 -8 0 -5",c,3)+ci(0,0,1.8,c),
  heart: (x: number, y: number, s: number, c: string = K.coral): string => at(x,y,s,el("M0 9Q-13 0 -12 -7Q-10 -13 -4 -12Q-1 -11 0 -8Q1 -11 4 -12Q10 -13 12 -7Q13 0 0 9Z",c)),
  coin: (x: number, y: number, r = 8): string => ci(x,y,r,K.sun)+ci(x,y,r*.62,"none",'stroke="#d79f2e" stroke-width="1.6"'),
  stack: (x: number, y: number, n: number): string => Array.from({length:n},(_, i) => bx(x-12,y-7-i*7,24,7,3.5,i%2?"#f7d480":K.sun,'stroke="#d79f2e" stroke-width="1"')).join(""),
  moon: (x: number, y: number, s = 1): string => at(x,y,s,el("M4 -13A13 13 0 1 0 13 5A11 11 0 0 1 4 -13Z",K.sun)+ci(18,-10,1.6,K.sun)+ci(-16,-12,1.4,K.sun)),
  sunr: (x: number, y: number, r = 10): string => ci(x,y,r,K.sun)+ln([0,45,90,135,180,225,270,315].map(a=>{const q=a*Math.PI/180,f = (n: number) => (x+n*Math.cos(q)).toFixed(1)+" "+(y+n*Math.sin(q)).toFixed(1);return`M${f(r+4)}L${f(r+8)}`}).join(""),K.sun,2.6),
  cal: (x: number, y: number, s = 1, mk = [4, 5]): string => at(x,y,s,bx(-20,-20,40,38,5,K.white)+el("M-20 -11V-15Q-20 -20 -15 -20H15Q20 -20 20 -15V-11Z",K.coral)+[0,1,2,3,4,5].map(i=>bx(-15+(i%3)*11,-6+(i>2?11:0),8,8,2,mk.includes(i)?K.green:"#e3e9f0")).join("")),
  clock: (x: number, y: number, r = 17): string => ci(x,y,r,K.white,`stroke="${K.navy}" stroke-width="3"`)+ln(`M${x} ${y-r*.55}V${y}L${x+r*.4} ${y+r*.25}`,K.navy,2.6),
  phone: (x: number, y: number, s = 1): string => at(x,y,s,bx(-8,-15,16,28,3.5,K.ink)+bx(-6,-12,12,20,1.5,K.sky)),
  calc: (x: number, y: number, s = 1): string => at(x,y,s,bx(-14,-19,28,38,4,K.navy)+bx(-10,-15,20,9,2,K.mint)+[0,1,2,3,4,5].map(i=>bx(-10+(i%3)*7.4,-2+(i>2?8:0),5.4,5.4,1.4,i===5?K.sun:K.blue)).join("")),
  plant: (x: number, y: number, s = 1): string => at(x,y,s,el("M0 -12Q-16 -16 -14 -32Q0 -28 0 -12ZM0 -12Q16 -18 13 -36Q-1 -30 0 -12Z",K.green)+el("M-9 -12H9L7 2H-7Z",K.coral)),
  board: (x: number, y: number, s = 1): string => at(x,y,s,bx(-26,-20,52,36,4,K.white)+ln("M-18 8V0M-7 8V-5M4 8V-9M15 8V-14",K.green,5)),
  suit: (x: number, y: number, s = 1): string => at(x,y,s,ln("M-6 -28V-36H6V-28",K.ink,2.6)+bx(-14,-28,28,30,5,K.coral)+ln("M-6 -22V-4M6 -22V-4","#cf6f56",2.4)+ci(-8,4,2.6,K.ink)+ci(8,4,2.6,K.ink)),
  plane: (x: number, y: number, s = 1): string => at(x,y,s,el("M-20 4L18 -14L6 12L-2 5Z",K.white)+el("M18 -14L-2 5L-3 13L3 8Z",K.blue)),
  shield: (x: number, y: number, s = 1): string => at(x,y,s,el("M0 -18L15 -12V0Q14 12 0 19Q-14 12 -15 0V-12Z",K.green)+ln("M-6 0L-1 5L7 -5",K.white,3.4)),
  umb: (x: number, y: number, s = 1, c: string = K.green): string => at(x,y,s,ln("M0 0V46",K.ink,2.6)+el("M-52 0Q-48 -38 0 -40Q48 -38 52 0Q43 -8 34 0Q26 -8 17 0Q8 -8 0 0Q-8 -8 -17 0Q-26 -8 -34 0Q-43 -8 -52 0Z",c)+el("M-17 0Q-12 -34 0 -40Q12 -34 17 0Q8 -8 0 0Q-8 -8 -17 0Z","#ffffff",'opacity=".28"')),
  shop: (x: number, y: number, s = 1): string => at(x,y,s,bx(-44,-58,88,60,3,K.cream)+[0,1,2,3,4,5].map(i=>el(`M${-48+i*16} -72H${-32+i*16}V-52Q${-40+i*16} -44 ${-48+i*16} -52Z`,i%2?K.white:K.coral)).join("")),
  doc: (x: number, y: number, s = 1): string => at(x,y,s,bx(-12,-16,24,31,3,K.white)+ln("M-7 -9H7M-7 -3H7M-7 3H2",K.blue,2.4)),
  badge: (x: number, y: number, s = 1): string => at(x,y,s,el("M-6 6L-9 21L0 16L9 21L6 6Z",K.coral)+ci(0,0,11,K.sun)+ln("M-4 0L-1 3L5 -4",K.white,3)),
  flag: (x: number, y: number, s = 1): string => at(x,y,s,ln("M0 0V-36",K.ink,2.6)+el("M1 -36L24 -29L1 -20Z",K.coral)),
  book: (x: number, y: number, s = 1): string => at(x,y,s,el("M0 -10Q-9 -16 -20 -13V6Q-9 3 0 9Q9 3 20 6V-13Q9 -16 0 -10Z",K.white)+ln("M0 -10V9M-14 -6L-5 -4M-14 0L-5 2M14 -6L5 -4M14 0L5 2",K.blue,1.8)),
  bag: (x: number, y: number, s = 1): string => at(x,y,s,ln("M-5 -12Q-5 -20 0 -20Q5 -20 5 -12",K.ink,2.2)+el("M-12 -13H12L14 10H-14Z",K.sun)+T.heart(0,-1,.45)),
  cap: el("M-24 -79L0 -89L24 -79L0 -69Z",K.navy)+el("M-12 -75V-68Q0 -62 12 -68V-75L0 -70Z",K.navy)+ln("M20 -79V-66",K.sun,2),
  soil: (x: number, y: number, w: number): string => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="4" fill="${K.navy}" opacity=".1"/>`,
  bed: (x: number, y: number, s = 1): string => at(x,y,s,bx(-52,-34,7,46,3,K.wood)+bx(45,-16,7,28,3,K.wood)+bx(-46,-10,92,14,4,K.white)+el("M-14 -14H40Q46 -14 46 -8V4H-14Z",K.blue)),
  house: (x: number, y: number, s = 1, c: string = K.coral): string => at(x,y,s,bx(-15,-20,30,22,2,K.white,`stroke="${K.navy}" stroke-opacity=".18"`)+el("M-20 -18L0 -36L20 -18Z",c)+T.heart(0,-8,.5,c)),
  crutch: (x: number, y: number): string => ln(`M${x} ${y}V${y-46}M${x-8} ${y-48}H${x+8}M${x} ${y-24}H${x+9}`,K.wood,4),
  cross: (x: number, y: number, s = 1): string => at(x,y,s,bx(-12,-12,24,24,6,K.white)+ln("M0 -6V6M-6 0H6",K.coral,4.4)),
};

// ---- the cast: the same few people come back all through the talk ----
const NAT: Person = {hair:"side",c:K.blue};
const MAY: Person = {hair:"long",hc:K.brown,c:K.coral};
const BEN: Person = {hair:"short",c:K.green,gl: true,sk:K.tan};
const PIM: Person = {hair:"bun",c:K.sun,hc:K.black};
const TEE: Person = {hair:"curly",hc:K.brown,c:K.navy,sk:K.tan};
const FON: Person = {hair:"bob",c:K.green};
const DAD: Person = {hair:"bald",hc:K.silver,c:K.sand};
const BOSS: Person = {hair:"bob",hc:K.black,c:K.navy};

// ---- the cards: a ground and a picture, 160 by 110 ----
const CARDS = {
  salary: [K.sky, () => bx(16,14,34,30,3,K.white)+ln("M33 14V44M16 29H50",K.sky,2.5)+P({...NAT,x:82,y:90,tie:K.navy,l:[-9,-6],r:[9,-6]})+T.lap(82,92,.95)+T.desk(80,92,132)+T.cup(128,92)+T.plant(32,92,.75)],
  free: [K.mint, () => T.sunr(28,26)+el("M42 104Q34 64 74 62Q120 60 122 104Z",K.coral,'opacity=".55"')+P({...MAY,c:K.sun,x:80,y:95,s:.88,l:[-11,-2],r:[11,-2]})+T.lap(80,98,.88)+T.cup(136,102)+T.soil(80,104,52)],
  biz: [K.cream, () => T.shop(80,104,1.25)+P({...FON,c:K.white,x:80,y:94,s:.85,l:[-27,-26,-4,8],r:[24,-4],front:el("M-13 -26H13L16 4H-16Z",K.green)+T.heart(0,-10,.5,K.white)})+bx(20,92,120,14,3,K.wood)+T.bag(122,82,.8)],
  new: [K.lemon, () => P({...TEE,c:K.blue,x:80,y:108,s:.98,m:"grin",hat:T.cap,l:[-31,-62,-4,6],r:[25,-34,8,8]})+T.doc(108,70,.85)+T.plane(30,34,.9)+ci(134,30,3,K.coral)+ci(124,18,2.4,K.green)],
  a: [K.cream, () => at(-24,-30,1.3,T.stack(80,92,2))],
  b: [K.mint, () => at(-24,-30,1.3,T.stack(64,92,2)+T.stack(94,92,4))],
  c: [K.sky, () => at(-24,-30,1.3,T.stack(52,92,2)+T.stack(80,92,4)+T.stack(108,92,6))],
  d: [K.lemon, () => T.stack(38,92,3)+T.stack(66,92,5)+T.stack(94,92,7)+T.stack(122,92,9)],
  eve: ["#33486e", () => T.moon(126,28)+P({...NAT,x:74,y:92,c:K.coral,l:[-9,-6],r:[9,-6]})+T.lap(74,94,.95)+T.desk(80,94,130)+ln("M118 94V72L108 62",K.sand,3)+el("M98 66L112 54L116 66Z",K.sun)],
  wkd: [K.mint, () => T.cal(114,56,1.25)+P({...PIM,x:56,y:104,m:"grin",r:[28,-44],l:[-22,-8]})],
  flex: [K.cream, () => T.clock(116,50,24)+P({...MAY,x:56,y:104,r:[32,-46],l:[-22,-8]})],
  full: [K.sky, () => T.sunr(126,28)+P({...BEN,x:78,y:104,tie:K.sun,m:"grin",l:[-22,-6],r:[24,-6]})+at(106,100,1,ln("M-5 -14V-19H5V-14",K.ink,2.4)+bx(-14,-14,28,20,4,K.wood)+bx(-3,-6,6,5,1,K.sun))],
  talk: [K.sky, () => P({...NAT,x:50,y:106,s:.9,m:"grin",r:[27,-34]})+P({...MAY,x:112,y:106,s:.9})+T.bub(50,20,.8,K.white,T.dots(K.blue))+T.bub(112,22,.8,K.coral,T.dots(K.white),-1)],
  know: [K.lemon, () => P({...FON,x:34,y:104,s:.8})+P({...DAD,x:126,y:104,s:.8})+P({...NAT,x:80,y:108,m:"grin",l:[-32,-52,-3,8],r:[32,-52,-3,8]})],
  sold: [K.blush, () => P({...PIM,c:K.green,x:62,y:106,r:[34,-30],m:"grin"})+T.bag(104,82,1.15)+T.coin(132,38)+T.coin(122,20,6)],
  care: [K.mint, () => P({...BOSS,c:K.coral,x:80,y:106,l:[-7,-19,-14,10],r:[7,-19,-14,10]})+T.heart(80,84,1.15,K.white)+T.heart(124,38,.9)+T.heart(36,48,.65)],
  num: [K.sky, () => P({...BEN,x:58,y:106,r:[32,-36]})+T.calc(108,58,1.35)],
  post: [K.lemon, () => P({...MAY,x:62,y:106,r:[29,-40],m:"grin"})+T.phone(94,58,1.25)+T.bub(126,34,.75,K.white,T.heart(0,-8,.7))],
  "25": [K.blush, () => P({...NAT,c:K.sand,x:80,y:112,s:1.12,m:"hmm",tilt:-6,l:[12,-14,-10,14],r:[-12,-12,-10,14]})+T.bub(130,34,.75,K.white,T.q(K.coral))],
  "50": [K.cream, () => P({...FON,c:K.blue,x:80,y:112,s:1.12,m:"flat"})+T.bub(130,34,.75,K.white,T.dots(K.sand))],
  "75": [K.sky, () => P({...MAY,x:74,y:112,s:1.12,m:"smile",r:[13,-46,16,2]})+T.shield(124,48,1.15)],
  "100": [K.mint, () => P({...BEN,x:80,y:112,s:1.12,m:"grin",l:[-31,-62,-4,6],r:[31,-62,-4,6]})+T.heart(130,34,1)+T.heart(30,36,.8)],
  money: [K.lemon, () => P({...NAT,x:58,y:106,m:"grin",r:[31,-34]})+T.stack(100,102,3)+T.stack(128,102,6)+T.coin(98,58)],
  passive: [K.mint, () => P({...MAY,x:52,y:106,r:[34,-28]})+at(108,100,1.35,el("M0 -14Q-1 -36 0 -40",K.green)+ln("M0 -12V-40",K.green,3)+el("M0 -20Q-15 -20 -16 -32Q-2 -32 0 -20ZM0 -26Q15 -26 16 -38Q2 -38 0 -26Z",K.green)+el("M-11 -13H11L8 3H-8Z",K.wood)+T.coin(0,-46,6)+T.coin(-15,-36,4.6)+T.coin(17,-42,4.6))],
  time: [K.sky, () => P({...FON,c:K.coral,x:46,y:92,s:.85})+P({hair:"short",hc:K.brown,c:K.sun,x:82,y:104,s:.62,m:"grin",l:[-26,-48,-2,6],r:[26,-48,-2,6]})+P({...BEN,x:118,y:92,s:.85})+T.heart(82,28,.95)+T.soil(82,106,60)+bx(22,90,120,16,8,K.green)],
  boss: [K.cream, () => T.shop(104,104,1)+P({...PIM,c:K.navy,x:46,y:106,m:"grin",r:[26,-42],l:[-20,-6]})+at(84,54,.8,ci(0,0,7,"none",`stroke="${K.sun}" stroke-width="4"`)+ln("M7 0H24V7M17 0V5",K.sun,4))],
  grow: [K.mint, () => bx(16,88,42,22,3,K.blue)+bx(60,70,42,40,3,K.green)+bx(104,52,42,58,3,K.navy)+T.flag(136,52,.9)+P({...NAT,c:K.coral,x:80,y:50,s:.52,legs:"walk",m:"grin",r:[27,-46,-2,6]})],
  trip: [K.sky, () => T.plane(124,28,1.1)+ln("M98 40Q84 48 70 44",K.white,2)+P({...MAY,c:K.sun,x:62,y:106,m:"grin",l:[-28,-56,-3,6],r:[25,-8],hat:el("M-32 -76Q0 -84 32 -76Q30 -71 0 -72Q-30 -71 -32 -76Z",K.sand)+el("M-16 -77Q-14 -94 0 -94Q14 -94 16 -77Q0 -81 -16 -77Z",K.sand)})+T.suit(104,102,1.05)],
  heir: [K.blush, () => P({...DAD,x:56,y:106,m:"smile",r:[27,-26]})+P({...TEE,x:112,y:108,s:.86,m:"grin",c:K.blue,l:[-28,-30]})+T.doc(84,72,.7)],
  help: [K.mint, () => T.umb(80,48,1.15,K.coral)+P({...FON,x:52,y:108,s:.72})+P({...DAD,x:108,y:108,s:.72})+P({...NAT,x:80,y:112,s:.72,m:"grin",r:[0,-26,14,8]})],
  sell: [K.blush, () => P({...NAT,x:68,y:108,m:"worry",l:[-17,-62,10,6],r:[21,-6]})+T.bub(118,38,.95,K.white,T.q(K.coral))],
  sure: [K.cream, () => P({...FON,c:K.sand,x:50,y:108,m:"hmm",r:[24,-34]})+bx(84,24,62,56,5,K.white)+ln("M92 62L104 44L114 58L126 36L138 52",K.coral,3.6)],
  busy: [K.sky, () => P({...MAY,x:62,y:96,m:"worry",l:[-17,-64,10,6],r:[9,-4]})+T.lap(64,98,.9)+T.desk(80,98,130)+T.clock(122,40,18)+T.doc(116,86,.65)+T.doc(122,84,.65)],
  know_: [K.lemon, () => P({...TEE,c:K.blue,x:56,y:108,m:"hmm",r:[15,-42,14,2]})+ci(110,36,9,K.grey)+el("M96 62Q96 48 110 48Q124 48 124 62Z",K.grey)+ci(136,60,8,K.grey)+el("M123 84Q123 71 136 71Q149 71 149 84Z",K.grey)+T.bub(136,28,.5,K.white,T.q(K.coral))],
  home: [K.mint, () => el("M14 58L50 28L86 58V108H14Z",K.white)+el("M8 60L50 24L92 60L86 66L50 35L14 66Z",K.coral)+P({...DAD,x:50,y:110,s:.8,m:"hmm",l:[11,-13,-10,14],r:[-11,-11,-10,14]})+P({...NAT,x:122,y:110,s:.86})],
  none: [K.sky, () => P({...PIM,x:80,y:110,s:1.05,m:"grin",l:[-31,-64,-4,6],r:[31,-64,-4,6]})+T.sunr(28,26)],
/* the scenes for the pages themselves */
  w1: [K.lemon, () => P({...BOSS,x:50,y:108,r:[27,-26],m:"grin"})+P({...NAT,x:110,y:108,l:[-28,-26]})],
  w2: [K.sky, () => P({...BOSS,x:48,y:108,r:[16,-46,14,2]})+P({...MAY,x:112,y:108,l:[-26,-36],m:"grin"})+T.bub(112,20,.75,K.white,T.dots(K.coral),-1)],
  w3: [K.mint, () => P({...BOSS,x:46,y:108,r:[30,-38]})+T.board(104,56,1.5)],
  w4: [K.blush, () => P({...BOSS,x:56,y:108,r:[30,-36],m:"grin"})+T.heart(104,66,1.6)+T.phone(134,58,1)],
  w5: [K.cream, () => P({...BOSS,x:52,y:108,r:[30,-40]})+T.cal(108,62,1.4,[2,4])],
  sick: [K.sky, () => T.cross(132,26)+P({...DAD,x:54,y:92,s:.86,m:"flat",l:0,r:0})+T.bed(74,96,1.05)+P({...FON,x:126,y:108,s:.82,l:[-28,-14]})],
  lost: [K.blush, () => P({...FON,c:K.navy,x:62,y:108,m:"flat",r:[24,-10]})+P({hair:"long",hc:K.brown,c:K.sun,x:104,y:108,s:.68,l:[-26,-12],r:[24,-4]})+T.heart(116,34,1.1)+T.heart(136,50,.55)],
  shock: [K.lemon, () => P({...TEE,c:K.blue,x:62,y:108,m:"smile",r:[28,-20]})+T.crutch(92,106)+T.shield(126,50,1.25)],
  old: [K.mint, () => T.sunr(28,26)+P({...DAD,x:64,y:108,m:"grin",r:[21,-8]})+P({hair:"bun",hc:K.silver,c:K.coral,x:106,y:108,m:"grin",l:[-21,-8]})+T.plant(142,106,.9)],
  c1: [K.lemon, () => P({...BOSS,x:42,y:108,s:.92,m:"grin",r:[30,-30]})+T.doc(80,66,.95)+P({...DAD,hair:"short",hc:K.black,c:K.blue,x:114,y:108,s:.92,l:[-26,-28]})],
  c2: [K.sky, () => T.cross(28,24)+P({hair:"short",c:K.mint,x:44,y:92,s:.86,m:"flat",l:0,r:0})+T.bed(64,96,1.05)+P({...BOSS,x:128,y:108,s:.86,l:[-16,-52,-10,4]})+T.phone(110,62,.75)],
  c3: [K.mint, () => T.house(126,106,1.9)+P({hair:"short",c:K.blue,x:52,y:108,m:"grin",s:.95,r:[28,-14]})+P({hair:"long",hc:K.brown,c:K.sun,x:90,y:108,s:.62,m:"grin",l:[-26,-48,-2,6]})+T.heart(72,26,.8)],
  t1: [K.lemon, () => P({...BOSS,x:50,y:108,m:"grin",r:[27,-26]})+P({...NAT,x:110,y:108,l:[-28,-26],m:"grin"})+T.shield(80,30,.75)],
  t2: [K.mint, () => T.board(104,52,1.5)+P({...BEN,x:46,y:108,m:"grin",r:[32,-40]})],
  t3: [K.sky, () => P({...NAT,x:80,y:92,m:"grin",l:[-14,-9],r:[14,-9]})+T.book(80,86,1.1)+T.desk(80,96,130)+T.badge(130,40,1.1)],
  me: [K.lemon, () => P({...BOSS,x:66,y:108,m:"grin",r:[31,-46]})+T.bub(118,40,1.1,K.white,T.heart(0,-8,.8))],
} satisfies Record<string, [ground: string, draw: () => string]>;
export type CardArt = keyof typeof CARDS;

export const cardArt = (k: CardArt): string => `<rect width="160" height="110" fill="${CARDS[k][0]}"/>${CARDS[k][1]()}`;

// ---- the wide scenes, with no ground of their own ----
const blob=(c: string, w = 320, h = 260) => el(`M${w*.08} ${h*.62}Q${w*.02} ${h*.2} ${w*.36} ${h*.12}Q${w*.66} ${h*.02} ${w*.88} ${h*.24}Q${w*1.02} ${h*.5} ${w*.92} ${h*.84}Q${w*.5} ${h*.94} ${w*.12} ${h*.86}Z`,c);

const SCENES = {
  salary: () => blob(K.sky)+bx(196,40,74,58,6,K.white)+ln("M233 40V98M196 69H270",K.sky,3)+T.moon(252,58,.7)+P({...NAT,x:150,y:182,s:1.75,tie:K.navy,m:"grin",l:[-9,-7],r:[9,-7]})+T.lap(150,186,1.7)+T.desk(160,186,250)+T.cup(244,186,1.5)+T.plant(62,186,1.5),
  free: () => blob(K.mint)+T.sunr(66,58,17)+el("M70 232Q50 144 142 140Q250 136 252 232Z",K.coral,'opacity=".6"')+P({...MAY,c:K.sun,x:158,y:200,s:1.75,m:"grin",l:[-11,-3],r:[11,-3]})+T.lap(158,208,1.7)+T.cup(276,230,1.5)+T.plant(42,232,1.7),
  biz: () => blob(K.lemon)+T.shop(166,226,2.2)+P({...FON,c:K.white,x:166,y:204,s:1.55,m:"grin",l:[-30,-54,-3,6],r:[24,-4],front:el("M-13 -26H13L16 4H-16Z",K.green)+T.heart(0,-10,.5,K.white)})+bx(62,202,208,26,4,K.wood)+T.bag(232,186,1.4),
  new: () => blob(K.lemon)+P({...TEE,c:K.blue,x:150,y:180,s:1.6,legs:"walk",m:"grin",l:[-31,-62,-4,6],r:[31,-60,-4,6]})+T.plane(254,62,1.6)+ln("M224 82Q200 98 214 118",K.sand,2.4)+T.flag(262,238,1.7)+T.soil(160,241,90)+T.plant(56,238,1.6),
  meet: () => blob(K.sky,320,200)+P({...BOSS,x:104,y:150,s:1.3,m:"grin",r:[27,-28]})+P({...NAT,x:214,y:150,s:1.3,l:[-27,-28]})+T.desk(160,152,220)+T.cup(144,152,1.1)+T.cup(178,152,1.1)+T.bub(110,34,1.1,K.white,T.dots(K.blue))+T.bub(214,36,1.1,K.coral,T.dots(K.white),-1),
  point: () => P({...BOSS,x:60,y:140,s:1.35,legs:"stand",m:"grin",r:[34,-52,-2,6]})+T.soil(60,192,34),
  coins: () => P({...NAT,x:60,y:92,s:1,legs:"stand",m:"grin",r:[31,-48,-3,6]})+T.stack(112,129,3)+T.stack(142,129,5)+T.stack(172,129,8)+T.coin(98,30)+T.soil(116,131,86),
  climb: () => P({...NAT,c:K.coral,x:50,y:96,legs:"walk",m:"grin",r:[31,-62,-4,6]})+T.flag(83,44,1),
  team: () => P({...MAY,x:44,y:112,s:.95})+P({...BEN,x:196,y:112,s:.95})+P({...BOSS,x:94,y:118,s:1.05,m:"grin"})+P({...PIM,x:146,y:118,s:1.05,m:"grin",l:[-22,-6]}),
  study: () => P({...NAT,x:60,y:92,s:1,m:"grin",l:[-14,-9],r:[14,-9]})+T.book(60,86,1.1)+T.badge(116,42,1.3)+T.desk(80,96,130),
  bye: () => blob(K.lemon,320,200)+P({...BOSS,x:110,y:132,s:1.2,legs:"stand",m:"grin",r:[37,-24,0,6],l:[-22,-6]})+P({...NAT,x:206,y:132,s:1.2,legs:"stand",m:"grin",l:[-37,-24,0,6],r:[31,-62,-4,6]})+T.soil(160,180,90)+T.heart(158,34,1.3),
  story: () => blob(K.lemon,320,260)+P({...BOSS,x:134,y:182,s:1.55,legs:"stand",m:"grin",l:[-22,-6],r:[32,-44,-2,6]})+T.bub(238,84,1.7,K.white,T.heart(0,-9,.95))+T.plant(68,238,1.5)+T.soil(140,242,80),
} satisfies Record<string, () => string>;
const SIZE: Partial<Record<SceneArt, [number, number]>> = { meet: [320, 200], bye: [320, 200], coins: [200, 140], point: [125, 200], team: [240, 120], climb: [120, 140], study: [160, 140] };
export type SceneArt = keyof typeof SCENES;

export const sceneArt = (k: SceneArt): { box: string; body: string } => ({ box: `0 0 ${(SIZE[k] ?? [320, 260]).join(" ")}`, body: SCENES[k]() });

/** a house for every family looked after in a year */
export function homesArt(n: number): { box: string; body: string } {
  const cols = n <= 36 ? 9 : n <= 84 ? 12 : n <= 160 ? 16 : 24;
  const roof = [K.coral, K.green, K.navy, K.sun];
  const body = Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / cols);
    return T.house(22 + (i % cols) * 44, 40 + row * 44, 1, roof[(i + row) % 4]);
  }).join("");
  return { box: `0 0 ${cols * 44} ${Math.ceil(n / cols) * 44 + 4}`, body };
}
