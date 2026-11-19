import type { Goal } from "./types";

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
 * Goal guidelines from AGENTS.md. Content lives in the engine so web and api
 * read the same words, and so the LLM can quote rather than invent them.
 */
export const GUIDES: Record<Goal, Guide> = {
  gain: {
    goal: "gain",
    title: "How to gain weight gradually",
    summary:
      "A practical guide to gradual weight gain, with tips on eating enough, strength training and tracking progress.",
    sections: [
      {
        heading: "Calories",
        points: [
          "Eat 10–15% above maintenance. Start with a modest increase and review your progress over time.",
          "Aim for 0.25–0.5 kg per week. Judge it on weekly averages, never on one morning.",
          "No gain in two weeks? Add 150–200 kcal and hold it steady.",
        ],
      },
      {
        heading: "Food",
        points: [
          "Protein 1.6–2.0 g per kg, spread over 4–5 eating times.",
          "Lean on calorie-dense whole foods: milk, peanut butter, oats, eggs, rice, olive oil, bananas, dates.",
          "Try milk or a shake if you find large meals hard to finish.",
          "If you fill up fast, cut back on raw salad volume at the start of a meal.",
        ],
      },
      {
        heading: "Training",
        points: [
          "Lift 3–4 times a week, full body or upper/lower.",
          "Progressive overload: add a little weight or a rep most weeks.",
          "Fit in a couple of easy cardio sessions if they work for you.",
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
      "Relying on a narrow range of foods",
      "So much cardio that the surplus disappears",
      "Changing your plan before you can see a trend",
    ],
  },
  lose: {
    goal: "lose",
    title: "How to lose fat gradually",
    summary:
      "Build a sustainable approach to fat loss with filling meals, regular movement and progress checks.",
    sections: [
      {
        heading: "Calories",
        points: [
          "Eat 15–20% below maintenance. Never below 1,200 kcal (women) or 1,500 kcal (men).",
          "Expect 0.5–1% of your body weight per week.",
          "Aim for a pace you can sustain.",
        ],
      },
      {
        heading: "Food",
        points: [
          "Protein 1.8–2.2 g per kg. It keeps your muscle and keeps you full.",
          "Fibre 25–35 g a day from vegetables, fruit, pulses and whole grains.",
          "Try filling options like salads, soups, popcorn and berries.",
          "Keep the foods you love in smaller amounts. Nothing is banned.",
        ],
      },
      {
        heading: "Movement",
        points: [
          "Build regular walking into your day. If it fits your routine, work toward 8,000–10,000 steps a day.",
          "Two or three strength sessions a week so you keep what you have.",
        ],
      },
      {
        heading: "When it stalls",
        points: [
          "Plateaus are normal every 4–6 weeks.",
          "Take a one-week diet break at maintenance, then resume.",
          "Review your sleep and stress. Both can affect your appetite.",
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
      "Following a routine that only works on weekdays",
      "Reading too much into normal day-to-day weight changes",
    ],
  },
  shape: {
    goal: "shape",
    title: "Build strength and change body composition",
    summary:
      "Eat near maintenance, follow a strength programme and track changes in strength or measurements over time.",
    sections: [
      {
        heading: "Calories",
        points: [
          "Maintenance, or 5–10% below it if your body fat is on the higher side.",
          "Aim for 2.0–2.4 g of protein per kg of body weight.",
          "Body composition changes take time. Review your progress over several weeks.",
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
    title: "Eat well and maintain your weight",
    summary:
      "Build regular meal habits and find food choices that help you maintain your weight.",
    sections: [
      {
        heading: "Calories",
        points: [
          "Eat at maintenance and let your weight sit in a 1–2 kg band.",
          "Aim for 1.4–1.6 g of protein per kg of body weight.",
        ],
      },
      {
        heading: "Food quality",
        points: [
          "Half your plate vegetables and fruit, most days.",
          "Whole grains over refined where you can taste the difference anyway.",
          "Fibre 14 g per 1,000 kcal; water about 35 ml per kg.",
          "Check packaged-food labels to help keep sodium under 2,300 mg a day.",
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
