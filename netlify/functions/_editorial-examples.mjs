// Approved Taste Trail coffee revision, 11 November 2026. The examples illustrate
// voice only. Their businesses and facts are never evidence for another article.
export function editorialExamples(publication = '') {
  if (!/taste trail/i.test(publication)) return '';
  return `You’re ordering coffee for the weekend. Something from a Peterborough business. Something you’re going to enjoy sitting down with, before the day turns into a search for your keys.
Then the website asks how you’d like the beans ground.
You thought “coffee” covered it.
You haven’t had your coffee yet. This feels unfair.
The grind is simply how finely the beans have been broken up. It needs to suit the coffee maker you already own.

The decision is about the mornings you actually have. An ambitious packet cannot create a leisurely breakfast.

Once the coffee is home, the easy mistake is to leave it open in the warm bit of the kitchen because you’ll be making another cup shortly.
“Shortly” has a way of becoming Thursday.`;
}
