import type { FastifyInstance } from "fastify";
import type { Prisma, Target as TargetRow } from "@nutrifree/db";
import {
  adaptKcal,
  assessSafety,
  computeTargets,
  targetsForKcal,
  type Profile as EngineProfile,
  type Targets as EngineTargets,
} from "@nutrifree/engine";
import { NotFoundError, UnprocessableError } from "../../utils/errors";
import { toEngineProfile } from "../profile/profile.schema";

/**
 * Nothing in this file does arithmetic. `computeTargets` and `adaptKcal` in
 * `@nutrifree/engine` are the only things that produce a number, so the server
 * and the offline client cannot disagree: same package, same input, same
 * output.
 */
export function buildTargetsService(fastify: FastifyInstance) {
  const { prisma } = fastify;

  function rowData(
    userId: string,
    profile: EngineProfile,
    targets: EngineTargets,
    source: "compute" | "adapt",
  ): Prisma.TargetUncheckedCreateInput {
    return {
      userId,
      source,
      profileSnapshot: profile as unknown as Prisma.InputJsonValue,
      bmr: targets.bmr,
      tdee: targets.tdee,
      kcal: targets.kcal,
      proteinG: targets.proteinG,
      fatG: targets.fatG,
      carbsG: targets.carbsG,
      fibreG: targets.fibreG,
      waterMl: targets.waterMl,
      sodiumMaxMg: targets.sodiumMaxMg,
      flooredToMinimum: targets.flooredToMinimum,
      bmrFormula: targets.bmrFormula,
      paceMinKgPerWeek: targets.paceKgPerWeek.min,
      paceMaxKgPerWeek: targets.paceKgPerWeek.max,
      explanations: targets.explanations as unknown as Prisma.InputJsonValue,
    };
  }

  /**
   * Compute and append. The safety rails come first: when the engine says not
   * to prescribe numbers, nothing is computed and nothing is stored — the
   * caller gets the reasons and a pointer to a professional instead.
   */
  async function compute(
    userId: string,
    options: { persist?: boolean; tx?: Prisma.TransactionClient } = {},
  ) {
    const client = options.tx ?? prisma;
    const row = await client.profile.findUnique({ where: { userId } });
    if (!row) throw new NotFoundError("No profile yet", "no-profile");

    const profile = toEngineProfile(row);
    const safety = assessSafety(profile);
    if (safety.blockPrescription) {
      throw new UnprocessableError(
        "We are not going to put you on a calorie target. Please talk to a doctor or dietitian first.",
        "safety-rails",
      );
    }

    const targets = computeTargets(profile);
    if (options.persist === false) {
      return { targets, safety, stored: null };
    }

    const stored = await client.target.create({
      data: rowData(userId, profile, targets, "compute"),
    });
    return { targets, safety, stored };
  }

  /**
   * Weekly adaptation. The engine decides whether to move calories and by how
   * much; this only supplies the measurements and records the answer.
   */
  async function adapt(userId: string, weeks: number) {
    const row = await prisma.profile.findUnique({ where: { userId } });
    if (!row) throw new NotFoundError("No profile yet", "no-profile");

    const latestTarget = await prisma.target.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });
    if (!latestTarget) {
      throw new NotFoundError(
        "No target to adapt yet; compute one first",
        "no-target",
      );
    }

    const since = new Date(Date.now() - weeks * 7 * 86400_000);
    const weighIns = await prisma.weighIn.findMany({
      where: { userId, measuredOn: { gte: since } },
      orderBy: { measuredOn: "asc" },
    });

    const first = weighIns[0];
    const last = weighIns[weighIns.length - 1];
    if (!first || !last || first.id === last.id) {
      throw new UnprocessableError(
        "Two weigh-ins at least a week apart are needed before we change anything",
        "not-enough-weigh-ins",
      );
    }

    const spanDays =
      (last.measuredOn.getTime() - first.measuredOn.getTime()) / 86400_000;
    if (spanDays < 7) {
      throw new UnprocessableError(
        "Two weigh-ins at least a week apart are needed before we change anything",
        "not-enough-weigh-ins",
      );
    }

    // The profile that matters now carries the latest measured weight.
    const profile: EngineProfile = { ...toEngineProfile(row), weightKg: last.weightKg };
    const safety = assessSafety(profile);
    if (safety.blockPrescription) {
      throw new UnprocessableError(
        "We are not going to put you on a calorie target. Please talk to a doctor or dietitian first.",
        "safety-rails",
      );
    }

    const adjustment = adaptKcal({
      currentKcal: latestTarget.kcal,
      goal: profile.goal,
      sex: profile.sex,
      observedWeeklyChangeKg:
        (last.weightKg - first.weightKg) / (spanDays / 7),
      paceKgPerWeek: {
        min: latestTarget.paceMinKgPerWeek,
        max: latestTarget.paceMaxKgPerWeek,
      },
    });

    // `targetsForKcal` is the engine rebuilding everything that follows from
    // the new calorie figure. Nothing is derived here.
    const targets = targetsForKcal(profile, adjustment.kcal);

    const stored = await prisma.target.create({
      data: rowData(userId, profile, targets, "adapt"),
    });
    return { targets, adjustment, stored };
  }

  async function latest(userId: string) {
    return prisma.target.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });
  }

  async function history(userId: string, take: number) {
    return prisma.target.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take,
    });
  }

  return { compute, adapt, latest, history };
}

export function toPublicTarget(row: TargetRow) {
  return {
    id: row.id,
    source: row.source,
    bmr: row.bmr,
    tdee: row.tdee,
    kcal: row.kcal,
    proteinG: row.proteinG,
    fatG: row.fatG,
    carbsG: row.carbsG,
    fibreG: row.fibreG,
    waterMl: row.waterMl,
    sodiumMaxMg: row.sodiumMaxMg,
    flooredToMinimum: row.flooredToMinimum,
    bmrFormula: row.bmrFormula,
    paceKgPerWeek: { min: row.paceMinKgPerWeek, max: row.paceMaxKgPerWeek },
    explanations: row.explanations,
    createdAt: row.createdAt.toISOString(),
  };
}
