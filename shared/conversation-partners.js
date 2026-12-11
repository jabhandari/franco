// The speaking partner for each situation (FRA-286, FRA-287), in
// CONVERSATION_SITUATIONS order. The page shows the partner and opener; the
// server plays the same partner when it writes the replies, so both pick
// them with `pick % length`.
export const CONVERSATION_PARTNERS = [
  { name: 'Karim', initial: 'K', role: 'Works at your local bakery', situation: 'At the bakery',
    opener: { french: 'Bonjour ! Qu’est-ce que je vous sers aujourd’hui ?', english: 'Hello! What can I get you today?' } },
  { name: 'Chloé', initial: 'C', role: 'Your friend from French class', situation: 'Tell her about your day',
    opener: { french: 'Salut ! Alors, ta journée ? Raconte-moi ce que tu as fait.', english: 'Hi! So, how was your day? Tell me what you did.' } },
  { name: 'Léa', initial: 'L', role: 'Your friend in Lyon', situation: 'Plan a weekend together',
    opener: { french: 'Salut ! Je suis libre ce week-end. On fait quelque chose ensemble ?', english: 'Hi! I’m free this weekend. Shall we do something together?' } },
  { name: 'Thomas', initial: 'T', role: 'Someone you meet at a party', situation: 'Meet someone new',
    opener: { french: 'Bonsoir ! Je ne crois pas qu’on se connaisse. Moi, c’est Thomas. Et toi ?', english: 'Good evening! I don’t think we’ve met. I’m Thomas. And you?' } },
];

/** The partner for a scenario pick; any whole number works, negatives included. */
export function partnerForPick(pick) {
  const count = CONVERSATION_PARTNERS.length;
  const index = ((Math.trunc(pick) % count) + count) % count;
  return CONVERSATION_PARTNERS[index];
}
