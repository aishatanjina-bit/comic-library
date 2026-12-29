#!/bin/bash
# One file to paste into the Supabase SQL Editor, for people without the command line tools.
cd "$(dirname "$0")"; { echo "-- The whole database in one go. Run once on an empty project."; echo "begin;"; cat migrations/*.sql; echo "commit;"; } > setup.sql
