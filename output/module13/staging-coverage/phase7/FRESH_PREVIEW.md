# Isolated staging lookup Preview

November 6, 2026, Asia/Manila.

The operator saved the prepared configuration for Preview branch
`module13-staging-qa`. The visible saved entries show the correct branch scope.
This uses ordinary addition of new branch-scoped settings. It does not edit
protected entries or bypass account verification.

The deployment candidate includes the locally validated runtime changes from
`6ffd31b8100ef0f838e454aacea49db24f9877af`. This documentation commit triggers a
new Preview build so it receives the newly saved settings.

The isolated QA source remains paused until the exact new deployment succeeds.
Ordinary sign-in, manual selection/import/refresh, profile processing, access
boundaries and cleanup are still to be verified for this new configuration.
The earlier branch authenticated QA users but returned disabled from its worker;
that attempt is not treated as a passing functional acceptance.

Production expanded coverage remains version 1 and is not activated by this push.
No Baserow write or protected-client change is included.
