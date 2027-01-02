-- Several weekdays, the nth weekday of a month, and a number of times. Rules from before stay valid.
ALTER TABLE public.schedules
  DROP CONSTRAINT IF EXISTS schedules_recurrence_rule_check,
  ADD CONSTRAINT schedules_recurrence_rule_check CHECK (
    recurrence_rule ~ (
      '^(FREQ=(DAILY|YEARLY)(;INTERVAL=[1-9][0-9]?)?'
      || '|FREQ=WEEKLY(;INTERVAL=[1-9][0-9]?)?(;BYDAY=(SU|MO|TU|WE|TH|FR|SA)(,(SU|MO|TU|WE|TH|FR|SA)){0,6})?'
      || '|FREQ=MONTHLY(;INTERVAL=[1-9][0-9]?)?(;BYDAY=(-1|[1-4])(SU|MO|TU|WE|TH|FR|SA))?)'
      || '(;UNTIL=[0-9]{8}|;COUNT=[1-9][0-9]{0,2})?$'
    )
  );
