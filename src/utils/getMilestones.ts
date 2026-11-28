import { formatNumber } from './scoreFormat'

const RANK_MILESTONES = [1, 10, 50, 100, 500, 1000, 5000, 10000, 25000, 50000, 100000]
const PP_STEP = 1000

/**
 * Milestones reached between two weekly updates:
 * every 1,000pp crossed and the best global rank tier entered.
 */
export function getMilestones ({
  previousPp,
  pp,
  previousRank,
  rank
}: {
  previousPp: number
  pp: number
  previousRank: number | null
  rank: number | null
}): string[] {
  const milestones: string[] = []

  if (previousPp > 0 && Math.floor(pp / PP_STEP) > Math.floor(previousPp / PP_STEP)) {
    milestones.push(`reached ${formatNumber(Math.floor(pp / PP_STEP) * PP_STEP)}pp`)
  }

  if (previousRank && rank && rank < previousRank) {
    const tier = RANK_MILESTONES.find(
      (milestone) => rank <= milestone && previousRank > milestone
    )

    if (tier === 1) {
      milestones.push('is now **#1 global**')
    } else if (tier) {
      milestones.push(`entered the top ${formatNumber(tier)}`)
    }
  }

  return milestones
}
