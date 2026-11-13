import type { Goal } from "./types.js";

export interface GuideSection {
  heading: string;
  points: string[];
}

export interface Guide {
  goal: Goal;
  title: string;
  /** One-line promise, shown on the guide card. */
  summary: string;
  sections: GuideSection[];
  /** What to watch instead of only the scale. */
  markers: string[];
  mistakes: string[];
}

/**
 * Goal guidelines from PLAN.md §6. Content lives in the engine so web and api
 * read the same words, and so the LLM can quote rather than invent them.
 */
export const GUIDES: Record<Goal, Guide> = {
  gain: {
    goal: "gain",
    title: "Gaining weight, the useful kind",
    summary:
      "A small surplus, enough protein, and heavy lifting — so what you add is muscle, not just weight.",
    sections: [
      {
        heading: "Calories",
        points: [
          "Eat 10–15% above maintenance. More is not faster, it is just fatter.",
          "Aim for 0.25–0.5 kg per week. Judge it on weekly averages, never on one morning.",
          "No gain in two weeks? Add 150–200 kcal and hold it steady.",
        ],
      },
      {
        heading: "Food",
        points: [
          "Protein 1.6–2.0 g per kg, spread over 4–5 eating times.",
          "Lean on calorie-dense whole foods: milk, peanut butter, oats, eggs, rice, olive oil, bananas, dates.",
          "Drink some of your calories — milk and shakes sit lighter than another plate.",
          "If you fill up fast, cut back on raw salad volume at the start of a meal.",
        ],
      },
      {
        heading: "Training",
        points: [
          "Lift 3–4 times a week, full body or upper/lower.",
          "Progressive overload: add a little weight or a rep most weeks.",
          "Keep cardio light — a couple of easy sessions, not daily running.",
        ],
      },
      {
        heading: "Recovery",
        points: [
          "Sleep 7–9 hours. Muscle is built while you are asleep.",
          "Take a rest day when you need one; growth happens between sessions.",
        ],
      },
    ],
    markers: [
      "Weekly average weight, up 0.25–0.5 kg",
      "Lifts going up over a month",
      "Clothes fitting differently in the shoulders and arms",
    ],
    mistakes: [
      "Skipping breakfast and trying to catch up at night",
      "Living on junk — you gain, but you feel bad doing it",
      "So much cardio that the surplus disappears",
      "Quitting in week three, right before it starts working",
    ],
  },
  lose: {
    goal: "lose",
    title: "Losing fat without losing your mind",
    summary:
      "A moderate deficit, high protein, plenty of volume — and a pace you can hold for months.",
    sections: [
      {
        heading: "Calories",
        points: [
          "Eat 15–20% below maintenance. Never below 1,200 kcal (women) or 1,500 kcal (men).",
          "Expect 0.5–1% of your body weight per week.",
          "Faster is not better: crash diets cost you muscle and come back.",
        ],
      },
      {
        heading: "Food",
        points: [
          "Protein 1.8–2.2 g per kg. It keeps your muscle and keeps you full.",
          "Fibre 25–35 g a day from vegetables, fruit, pulses and whole grains.",
          "Volume eating: big salads, soups, broth, popcorn, berries — lots of food, few calories.",
          "Keep the foods you love in smaller amounts. Nothing is banned.",
        ],
      },
      {
        heading: "Movement",
        points: [
          "8,000–10,000 steps a day does more than an hour on a treadmill once a week.",
          "Two or three strength sessions a week so you keep what you have.",
        ],
      },
      {
        heading: "When it stalls",
        points: [
          "Plateaus are normal every 4–6 weeks.",
          "Take a one-week diet break at maintenance, then resume.",
          "Check sleep and stress first — both quietly raise hunger.",
        ],
      },
    ],
    markers: [
      "7-day average weight, not today's number",
      "Waist measurement monthly",
      "Photos monthly, same light, same time of day",
      "Strength holding steady",
    ],
    mistakes: [
      "All-or-nothing: one off-plan meal, then the week is written off",
      "Cutting whole food groups you actually enjoy",
      "Tight all week, undone over the weekend",
      "Weighing yourself daily and panicking at water weight",
    ],
  },
  shape: {
    goal: "shape",
    title: "Changing your shape",
    summary:
      "Eat near maintenance, push protein high, train with a real programme. The scale barely moves; you look different.",
    sections: [
      {
        heading: "Calories",
        points: [
          "Maintenance, or 5–10% below it if your body fat is on the higher side.",
          "Protein 2.0–2.4 g per kg — the highest of any goal.",
          "Be patient: recomposition is slow, and it is permanent when it comes.",
        ],
      },
      {
        heading: "Training",
        points: [
          "Three to five structured sessions a week.",
          "10–20 hard sets per muscle group per week.",
          "Take 20–40 g of protein within about two hours of training.",
          "Deload roughly every 6–8 weeks. Fatigue hides progress.",
        ],
      },
      {
        heading: "Cardio",
        points: [
          "Twice a week for your heart, not to burn food.",
          "Keep it easy enough that it does not eat into your lifting.",
        ],
      },
    ],
    markers: [
      "Strength numbers climbing",
      "Waist-to-height ratio under 0.5",
      "Scan silhouette and photos over 8–12 weeks",
    ],
    mistakes: [
      "Chasing the scale when shape is the goal",
      "Protein too low to build anything",
      "Programme-hopping every three weeks",
      "Never deloading, then wondering why nothing moves",
    ],
  },
  maintain: {
    goal: "maintain",
    title: "Eating well, staying where you are",
    summary:
      "Hold your weight, eat better food, and keep your energy steady through the day.",
    sections: [
      {
        heading: "Calories",
        points: [
          "Eat at maintenance and let your weight sit in a 1–2 kg band.",
          "Protein 1.4–1.6 g per kg keeps muscle without any effort.",
        ],
      },
      {
        heading: "Food quality",
        points: [
          "Half your plate vegetables and fruit, most days.",
          "Whole grains over refined where you can taste the difference anyway.",
          "Fibre 14 g per 1,000 kcal; water about 35 ml per kg.",
          "Sodium under 2,300 mg — mostly a packaged-food question.",
        ],
      },
      {
        heading: "Habits",
        points: [
          "Three or four meals at roughly the same times.",
          "Strength work twice a week protects you as you age.",
          "Weigh in weekly, same morning, same conditions.",
        ],
      },
    ],
    markers: [
      "Weight stable within 1–2 kg",
      "Energy steady, no afternoon crash",
      "Waist measurement unchanged",
    ],
    mistakes: [
      "Drifting up 5 kg a year without noticing",
      "Protein too low once you stop tracking",
      "Skipping strength work because nothing hurts yet",
    ],
  },
};

export function guideFor(goal: Goal): Guide {
  return GUIDES[goal];
}
