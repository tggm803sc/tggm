# CodeRabbit advisory pilot

This is a synthetic review sample, not production guidance or a release change. Do not merge this pilot.

## Mock loading check

The mock page must give up and show **Try again** within 2.5 seconds total. It tries once more if the first attempt stalls:

| Step | Maximum wait |
| --- | ---: |
| First attempt | 2.0 seconds |
| Delay before retry | 0.5 seconds |
| Retry | 2.0 seconds |

The timer is restarted for the retry. This example uses invented timings and contains no production routes, user data, or runnable code.
