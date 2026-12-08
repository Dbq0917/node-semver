'use strict'

const Range = require('../classes/range')
const parseOptions = require('../internal/parse-options')
const { minimumFromComparators } = require('../internal/range-witness')

const minVersion = (range, options) => {
  range = new Range(range, options)
  options = parseOptions(options)

  let minver = null
  for (let i = 0; i < range.set.length; ++i) {
    const comparators = range.set[i]
    const setMin = minimumFromComparators(comparators, options, [comparators])
    if (setMin && (!minver || setMin.compare(minver) < 0)) {
      minver = setMin
    }
  }

  return minver
}
module.exports = minVersion
