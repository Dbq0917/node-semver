'use strict'

const SemVer = require('../classes/semver')
const Comparator = require('../classes/comparator')
const { ANY } = Comparator
const Range = require('../classes/range')
const parseOptions = require('../internal/parse-options')
const { minimumFromComparators } = require('../internal/range-witness')
const gt = require('../functions/gt')
const lt = require('../functions/lt')
const lte = require('../functions/lte')
const gte = require('../functions/gte')

const legacyOutside = (version, range, hilo, options) => {
  let gtfn, ltefn, ltfn, comp, ecomp
  switch (hilo) {
    case '>':
      gtfn = gt
      ltefn = lte
      ltfn = lt
      comp = '>'
      ecomp = '>='
      break
    case '<':
      gtfn = lt
      ltefn = gte
      ltfn = gt
      comp = '<'
      ecomp = '<='
      break
  }

  for (let i = 0; i < range.set.length; ++i) {
    const comparators = range.set[i]

    let high = null
    let low = null

    comparators.forEach((comparator) => {
      if (comparator.semver === ANY) {
        comparator = new Comparator('>=0.0.0')
      }
      high = high || comparator
      low = low || comparator
      if (gtfn(comparator.semver, high.semver, options)) {
        high = comparator
      } else if (ltfn(comparator.semver, low.semver, options)) {
        low = comparator
      }
    })

    if (high.operator === comp || high.operator === ecomp) {
      return false
    }

    if ((!low.operator || low.operator === comp) &&
        ltefn(version, low.semver)) {
      return false
    } else if (low.operator === ecomp && ltfn(version, low.semver)) {
      return false
    }
  }
  return true
}

const outside = (version, range, hilo, options) => {
  version = new SemVer(version, options)
  range = new Range(range, options)
  options = parseOptions(options)

  if (hilo !== '>' && hilo !== '<') {
    throw new TypeError('Must provide a hilo val of "<" or ">"')
  }

  if (range.test(version)) {
    return false
  }

  // An empty range has no versions to be outside of.
  let nonEmpty = false
  for (let i = 0; i < range.set.length && !nonEmpty; ++i) {
    const comparators = range.set[i]
    nonEmpty = !!minimumFromComparators(comparators, options, [comparators])
  }
  if (!nonEmpty) {
    return false
  }

  const higher = legacyOutside(version, range, '>', options)
  const lower = legacyOutside(version, range, '<', options)
  if (hilo === '>') {
    return higher
  }
  // A prerelease can fall in the gap between stable versions.  When both
  // legacy edges match, keep the greater-than answer so the two calls can
  // never disagree at the same time.
  return lower && !higher
}

module.exports = outside
