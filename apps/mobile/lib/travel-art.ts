// Printed travel poster covers. No account photos, map coordinates, or remote URLs.
const sky = (color: string, scene: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="220" viewBox="0 0 180 220" preserveAspectRatio="xMidYMid slice">
  <path fill="${color}" d="M0 0h180v220H0z"/>${scene}</svg>`;
const birds =
  '<path d="M29 62q6-2 10 4 3-6 10-6M50 51q4-1 7 3 4-5 8-4" fill="none" stroke="#214750" stroke-width="2.2" stroke-linecap="round"/>';
const lighthouse = `<path d="M113 132l4-60h14l6 60" fill="#FFF7D9"/><path d="M116 93h17l2 16h-20M114 74h20v5h-20M115 64l9-8 9 8" fill="#D34E34"/><path d="M118 65h12v8h-12zM122 83h3v6h-3zM122 115h3v6h-3z" fill="#254559"/>`;
const waves =
  '<path d="M0 150h42m8 0h12m37-9h23m-54 24h37m-87 7h13m89-14h47m-85-4h14" stroke="#FFFCEB" stroke-width="2" opacity=".7"/>';
const pines = (x: number, y: number, size: number, fill: string) =>
  `<path transform="translate(${x} ${y}) scale(${size})" d="M0 0L-9 24l5-2-11 20 7-2-12 23h40L8 40l7 2L4 22l5 2Z" fill="${fill}"/>`;
const palace = [0, 1, 2]
  .map((i) => {
    const w = 25 + i * 10;
    return `<g transform="translate(94 ${62 + 23 * i})"><path d="M-${w - 12} 3h${2 * w - 24}v23h-${2 * w - 24}" fill="#AB4026"/><path d="M-5 5H5v21H-5z" fill="#FFCF83"/><path d="M-${w} -4q${w} 13 ${w * 2} 0l-7 12H-${w - 7}Z" fill="#233F45"/></g>`;
  })
  .join('');
export const covers = [
  sky(
    '#8AD5E2',
    `<circle cx="140" cy="66" r="32" fill="#FFE8A1"/>${birds}<path d="M0 106l32-9 24 13 32 6v24H0" fill="#4E9CAA"/><path d="M0 122h180v98H0" fill="#208DA3"/>${lighthouse}<path d="M180 95l-25 16-7 12-41 2-27 14h100" fill="#276355"/>${waves}<path d="M0 137l35 14 27 25 70 7 48-21v58H0" fill="#144D50"/>`
  ),
  sky(
    '#FFBC99',
    `<circle cx="60" cy="85" r="42" fill="#FFECBD"/><path d="M0 110l45-18 48 33 54-37 33-14v146H0" fill="#CE7061"/><path d="M94 45v18" stroke="#233F45" stroke-width="3"/>${palace}<path d="M0 104q39 33 91 30t89-31v117H0" fill="#284E50"/><path d="M0 70q19 20 47 13t25 20Q46 91 0 95" fill="#E88079"/>`
  ),
  sky(
    '#92CECE',
    `<circle cx="89" cy="58" r="26" fill="#F9F3BD"/><path fill="#477E77" d="M0 134L71 71l16 12 21-22 72 77v82H0"/><path d="M69 73l17 23 24-34 17 28-20-9-17 24" fill="#E2F0DB"/><path d="M0 100q90 88 180 0v120H0" fill="#78A864"/><path d="M68 220q91-58 12-77-27-7 12-13-15 6-3 8 86 12 89 82" fill="#FBE9AB"/>${pines(16, 59, 1.7, '#184D43')}${pines(50, 115, 1, '#265F51')}${pines(165, 82, 1.6, '#20544A')}`
  ),
  sky(
    '#5B6598',
    `<circle cx="132" cy="54" r="22" fill="#FFCF94"/><path d="M0 116l54-35 72 32 54-22v129H0" fill="#343F6F"/><path d="M63 104l5-53 5 53M66 50l2-32 2 32M0 125h21V93h14v34h48v-16h17v16h10V96h14v34h26V79h20v52h10v89H0" fill="#172F51"/><path d="M28 100v23m61-5v15m27-30v30m43-44v48" stroke="#FFCF83" stroke-dasharray="3 4" stroke-width="4"/><path d="M59 51h18v9H59z" fill="#F5895A"/>${waves}`
  ),
  sky(
    '#F7956E',
    `<circle cx="84" cy="106" r="43" fill="#FFE499"/>${birds}<path fill="#C06658" d="M0 86l69 41h58l53-27v39H0"/><path d="M0 125h180v95H0" fill="#6B7177"/>${waves}<path d="M103 123l13-24v24m3-34v34h24" fill="#FFF1C5"/><path d="M95 126h50l-8 7h-34" fill="#163D49"/><path d="M0 144q28 13 50 33l56 7 74-16v52H0" fill="#17424B"/>`
  ),
  sky(
    '#E6EABB',
    `<circle cx="55" cy="72" r="32" fill="#FF976B"/>${birds}<path d="M0 141Q120 76 180 91v129H0" fill="#83AD66"/><path d="M0 112q90 6 180 43v65H0" fill="#438363"/><path d="M119 114V90h26v24" fill="#FFF4CA"/><path d="M113 92l18-19 21 19" fill="#C44939"/><path d="M0 168q90-46 180-30v82H0" fill="#175E51"/>${pines(102, 64, 0.9, '#164638')}${pines(165, 38, 1.3, '#1C5749')}`
  ),
];
export function coverIndex(region: string, id: number): number {
  if (/제주|인천|강릉|속초|울릉/.test(region)) return 0;
  if (/경주|전주/.test(region)) return 1;
  if (/평창|설악|지리산|정선|태백/.test(region)) return 2;
  if (/서울/.test(region)) return 3;
  if (/부산|여수/.test(region)) return 4;
  if (/순천|보성/.test(region)) return 5;
  return Math.abs(id) % covers.length;
}
