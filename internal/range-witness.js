'use strict'

const SemVer = require('../classes/semver')
const Comparator = require('../classes/comparator')
const parseOptions = require('./parse-options')
const { MAX_SAFE_INTEGER } = require('./constants')

const ANY = Comparator.ANY

// A range only admits prereleases for tuples explicitly named by a
// comparator in that set.  Keep this in one place so that every operation
// that has to produce a concrete version agrees with Range#test.
const testSet = (set, version, options) => {
  for (let i = 0; i < set.length; i++) {
    if (!set[i].test(version)) {
      return false
    }
  }

  if (version.prerelease.length && !options.includePrerelease) {
    for (let i = 0; i < set.length; i++) {
      const allowed = set[i].semver
      if (allowed === ANY || !allowed.prerelease.length) {
        continue
      }
      if (allowed.major === version.major &&
          allowed.minor === version.minor &&
          allowed.patch === version.patch) {
        return true
      }
    }
    return false
  }

  return true
}

const tuple = version => `${version.major}.${version.minor}.${version.patch}`

// The smallest prerelease in a tuple is always `<tuple>-0`.
const lowestPrerelease = (version, options) =>
  new SemVer(`${tuple(version)}-0`, options)

// The smallest version greater than `version` that the current options
// allow.  With includePrerelease disabled that is the next stable release;
// otherwise it is the next patch as `-0`.
const nextVersion = (version, options) => {
  if (version.prerelease.length) {
    return new SemVer(
      `${tuple(version)}-${version.prerelease.join('.')}.0`,
      options
    )
  }

  let major = version.major
  let minor = version.minor
  let patch = version.patch
  if (patch < MAX_SAFE_INTEGER) {
    patch++
  } else if (minor < MAX_SAFE_INTEGER) {
    minor++
    patch = 0
  } else if (major < MAX_SAFE_INTEGER) {
    major++
    minor = 0
    patch = 0
  } else {
    return null
  }

  return new SemVer(
    `${major}.${minor}.${patch}${options.includePrerelease ? '-0' : ''}`,
    options
  )
}

const passes = (comparators, version, options, policySets) => {
  for (let i = 0; i < comparators.length; i++) {
    if (!comparators[i].test(version)) {
      return false
    }
  }

  if (policySets) {
    for (let i = 0; i < policySets.length; i++) {
      if (!testSet(policySets[i], version, options)) {
        return false
      }
    }
  }

  return true
}

// Find the least version admitted by a conjunction of comparators.  This is
// the common source of truth for intersections, outside checks and
// minVersion, so a reported non-empty range always has a real witness.
const minimumFromComparators = (comparators, options, policySets) => {
  options = parseOptions(options)

  let lower = null
  let lowerStrict = false
  const exact = new Set()
  const candidates = []
  const added = new Set()

  const add = candidate => {
    if (!candidate || added.has(candidate.version)) {
      return
    }
    added.add(candidate.version)
    candidates.push(candidate)
  }

  for (let i = 0; i < comparators.length; i++) {
    const comparator = comparators[i]
    const version = comparator.semver
    if (version === ANY) {
      continue
    }

    if (comparator.operator === '') {
      exact.add(version.version)
    } else if (comparator.operator.startsWith('>')) {
      const order = lower ? version.compare(lower) : 1
      const strict = comparator.operator === '>'
      if (order > 0) {
        lower = version
        lowerStrict = strict
      } else if (order === 0) {
        lowerStrict = lowerStrict || strict
      }
    }

    if (version.prerelease.length) {
      // A prerelease comparator both bounds the set and opts its tuple in.
      const tupleVersion = new SemVer(tuple(version), options)
      add(lowestPrerelease(version, options))
      add(tupleVersion)
    }
  }

  if (exact.size > 1) {
    return null
  }

  if (exact.size === 1) {
    const candidate = new SemVer([...exact][0], options)
    return passes(comparators, candidate, options, policySets) ? candidate : null
  }

  if (lower) {
    const candidate = lowerStrict
      ? nextVersion(lower, options)
      : new SemVer(lower.version, options)
    add(candidate)
    if (lower.prerelease.length) {
      add(new SemVer(tuple(lower), options))
    }
  } else {
    add(new SemVer('0.0.0', options))
    add(new SemVer('0.0.0-0', options))
  }

  let minimum = null
  for (const candidate of candidates) {
    if (!passes(comparators, candidate, options, policySets)) {
      continue
    }
    if (!minimum || candidate.compare(minimum) < 0) {
      minimum = candidate
    }
  }
  return minimum
}

module.exports = {
  minimumFromComparators,
  testSet,
}
