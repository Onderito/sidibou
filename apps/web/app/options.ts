export const choices = {
  mechouia: ["Slata méchouia", "Grilled salad", "سلطة مشوية", "สลัดเมชูยา"],
  harissa: ["Harissa", "Harissa", "هريسة", "ซอสฮาริสซา"],
  mayo: ["Mayonnaise", "Mayonnaise", "مايونيز", "มายองเนส"],
  ketchup: ["Ketchup", "Ketchup", "كاتشب", "ซอสมะเขือเทศ"],
  bbq: ["Barbecue", "BBQ", "صلصة الشواء", "ซอสบาร์บีคิว"],
  kiri: ["Kiri", "Kiri cheese", "جبنة كيري", "เพิ่มชีสคีรี"],
  meat: ["Viande supplémentaire", "Extra meat", "لحم إضافي", "เพิ่มเนื้อ"],
  mild: ["Sans piment", "No chili", "بدون فلفل حار", "ไม่ใส่พริก"],
  onion: ["Sans oignon", "No onion", "بدون بصل", "ไม่ใส่หัวหอม"],
  apart: ["Sauce à part", "Sauce on the side", "الصلصة على الجانب", "แยกซอส"],
};
export type Choice = keyof typeof choices;
export const sauces: Choice[] = [
  "mechouia",
  "harissa",
  "mayo",
  "ketchup",
  "bbq",
];
export const extras: Choice[] = ["kiri", "meat"];
export const fee = (code: Choice) =>
  code === "kiri" ? 50 : code === "meat" ? 100 : 0;
export const extraPrice = (codes: Choice[]) =>
  codes.reduce((n, code) => n + fee(code), 0);
export const fullOptions = (id: string) =>
  Number(id.slice(-2)) >= 12 && Number(id.slice(-2)) <= 23;
export function parseLine(key: string) {
  const [id, ...codes] = key.split(":");
  return { id, codes: codes as Choice[] };
}
export function validLine(key: string) {
  const { id, codes } = parseLine(key);
  const count = codes.filter((c) => sauces.includes(c)).length;
  return (
    !codes.length ||
    (Number(id.slice(-2)) <= 24 &&
      new Set(codes).size === codes.length &&
      codes.every(
        (c) =>
          Object.hasOwn(choices, c) &&
          (fullOptions(id) || c === "mild" || c === "onion"),
      ) &&
      count <= 1 &&
      (!codes.includes("apart") || count === 1) &&
      !(codes.includes("harissa") && codes.includes("mild")))
  );
}
