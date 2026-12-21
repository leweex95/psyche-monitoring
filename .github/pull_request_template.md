## Summary

## Verification

## Release

Before merging, the repository owner records `/approve-release <full PR head SHA>`
for production eligibility, whether or not automatic release is requested.
Repeat after new commits; `/revoke-release <full PR head SHA>` cancels approval.

- [ ] Deploy to production after merge

For an automatic release, an authorized maintainer must also comment
`/authorize-production <full PR head SHA>` before merging. Repeat the command
after new commits. Use `/cancel-production <full PR head SHA>` to revoke it.
The checkbox alone never authorizes deployment.
