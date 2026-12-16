-- Czech words for changelog entries (CLAUDE.md §13zv): the Quante overview (quantecode.com/) shows the
-- three newest published entries; on the Czech page it uses title_cs / summary_cs when they are filled,
-- else the English title and the first paragraph of the description. /changelog stays English.
-- Safe to run twice.
alter table changelog_entries add column if not exists title_cs text;
alter table changelog_entries add column if not exists summary_cs text;
