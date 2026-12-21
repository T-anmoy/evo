-- Only The English School is served today. The other two rows are kept, inactive,
-- because existing subscriptions, calendars and invoices still refer to them.
UPDATE schools SET active=0 WHERE slug IN ('kuwait-english-school','american-creativity-academy');
-- Move only the seeded records, matched by their seeded identifiers. Any other
-- student at an inactive school is asked to choose a school before booking again.
UPDATE students SET school='The English School'
 WHERE civil_id IN ('289011234567','295042198765')
   AND parent_id IN (SELECT id FROM parents WHERE civil_id='111111111111')
   AND school IN ('Kuwait English School','American Creativity Academy');
UPDATE school_admins SET school='The English School'
 WHERE email='admin@kes.evomeals.demo' AND school='Kuwait English School';
