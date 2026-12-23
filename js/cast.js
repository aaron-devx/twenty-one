/* Twenty-One: the computer rivals. Strength (str) is on the same scale as Elo, strongest first.
   Their number in this list is part of the saved ladder, so change names freely but keep the count and the order. */
(function (root) {
  const LL = root.LL = root.LL || {};
  const person = (name, look, str, tone, skin) => ({ name, look, str, tone: tone || 0, skin: skin || 'paper' });
  LL.RIVALS = [
    person('TheHouse', 'dealer', 1232, 0, 'static'), person('lastcardlena', 'widow', 1206, 0, 'gold'), person('mr_pennyworth', 'banker', 1184, 0, 'gold'),
    person('hopper_no9', 'rabbit', 1176, 0, 'molten'), person('Grindhouse', 'butcher', 1168, 0, 'molten'), person('vanishing_vic', 'magician', 1160, 0, 'neon'),
    person('nightshift_nan', 'nurse', 1153, 1, 'neon'), person('KnockoutKeane', 'boxer', 1146, 0, 'steel'), person('quietplease', 'mime', 1139, 0, 'velvet'),
    person('sparkplugsue', 'mechanic', 1132, 1, 'steel'), person('floor13', 'usher', 1124, 0, 'velvet'), person('low_altitude', 'pilot', 1117, 0, 'steel'),
    person('returntosender', 'crate', 1110, 0, 'cardboard'), person('BlackVeilBea', 'widow', 1103, 1, 'velvet'), person('overdraft', 'banker', 1096, 1, 'xray'),
    person('burrow_boss', 'rabbit', 1089, 1, 'xray'), person('cleaver_cal', 'butcher', 1082, 1, 'xray'), person('sawnlady', 'magician', 1075, 1, 'ticket'),
    person('southpaw_sid', 'boxer', 1068, 1, 'ticket'), person('invisiblebox', 'mime', 1061, 1, 'blueprint'), person('GreaseMonk', 'mechanic', 1054, 0, 'blueprint'),
    person('mind_the_doors', 'usher', 1047, 1, 'ticket'), person('bandage_betty', 'nurse', 1040, 0, 'xray'), person('tailspin_ty', 'pilot', 1032, 1, 'blueprint'),
    person('thisSideUp', 'crate', 1025, 1, 'cardboard'), person('mourningdove', 'widow', 1018, 2, 'slate'), person('compound_int', 'banker', 1010, 2, 'slate'),
    person('carrot_fund', 'rabbit', 1002, 2, 'cardboard'), person('meatlocker', 'butcher', 994, 2, 'slate'), person('pickacard_pat', 'magician', 986, 2, 'ticket'),
    person('glassjaw', 'boxer', 978, 2, 'slate'), person('shhhhh', 'mime', 970, 2), person('loose_bolt', 'mechanic', 961, 2, 'cardboard'),
    person('ticketsplease', 'usher', 952, 2, 'slate'), person('ward_seven', 'nurse', 943, 2), person('emergency_exit', 'pilot', 934, 2),
    person('fragile_frank', 'crate', 924, 2, 'cardboard'), person('petty_cash', 'banker', 914, 3), person('thumper_jr', 'rabbit', 903, 3),
    person('mystery_meat', 'butcher', 891, 3), person('card_up_sleeve', 'magician', 878, 3), person('firstround_out', 'boxer', 864, 3),
    person('forgot_my_line', 'mime', 849, 3), person('new_guy_dave', 'mechanic', 834, 3)
  ];
  LL.RIVALS.forEach((r, i) => { r.id = i; });

  // Who you can pick in practice, easiest first.
  LL.PRACTICE = ['new_guy_dave', 'glassjaw', 'bandage_betty', 'quietplease', 'vanishing_vic', 'TheHouse'];
  LL.rivalByName = name => LL.RIVALS.find(r => r.name === name);
  if (typeof module !== 'undefined') module.exports = LL;
})(typeof globalThis !== 'undefined' ? globalThis : this);
