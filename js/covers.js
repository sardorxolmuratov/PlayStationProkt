// The numbers identify local cover images.
export const covers=new Map([
  ["GTA 6",0],
  ["EA Sports FC 25",1],
  ["Mortal Kombat 1",2],
  ["Red Dead Redemption 2",4],
  ["Spider-Man 2",5],
  ["It Takes Two",6],
  ["Blur",8],
  ["Tekken 6",10],
  ["PES 2013",12],
  ["Mortal Kombat 9",14],
  ["Minecraft",15],
  ["GTA 5",17],
  ["FIFA 19",18],
  ["Crash Team Racing",27],
  ["Mortal Kombat 11",29],
  ["eFootball PES 2021",30],
  ["Spider-Man: Miles Morales",34],
  ["UFC 4",35],
  ["Call of Duty: Modern Warfare II",37],
  ["The Last of Us Part II",41],
  ["Ghost of Tsushima",44],
  ["UFC 5",58],
  ["A Way Out",63],
  ["EA Sports FC 26",67],
  ["Tekken 7",77],
  ["EA Sports FC 27",100],
  ["Forza Horizon 5",102],
  ["Fortnite",103],
  ["Spider-Man",104],
  ["Uncharted",105],
  ["Gran Turismo 7",106],
  ["Assassin’s Creed Mirage",107],
  ["Ghost of Yōtei",108],
  ["Call of Duty: Vanguard",109],
  ["FIFA 23",111],
  ["FIFA 22",112],
  ["Call of Duty: Black Ops 4",113],
  ["Injustice 2",114],
  ["TMNT: Shredder’s Revenge",115],
  ["Marvel’s Avengers",116],
  ["UFC 3",117],
  ["PES 27",118]
]);

export function coverSrc(name){
 const id=covers.get(name);
 return 'assets/game'+id+([117,118].includes(id)?'.svg':'.webp');
}

// Keep existing cart and favorite keys while accepting familiar names.
export const gameLabel=name=>name==='EA Sports FC 27'?'FIFA 27 (EA Sports FC 27)':name;
