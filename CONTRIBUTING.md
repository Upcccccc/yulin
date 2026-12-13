# Share a project on Yulin

Use **Submit Project** on the [site](https://upcccccc.github.io/journey-to-the-west/) and paste the starter prompt into your coding assistant. You can also follow the [submission guide and example](skills/nimbus-submit-project/SKILL.md) yourself.

1. Put one project.json and the public figures it references in `content/workstreams/<slug>/`. Use the original author order. Include only public material. Include evidence and figure attribution in the PR.
2. Preview in a disposable copy with `python3 .github/scripts/intake.py --site .` and `python3 .github/scripts/discord_projects.py --site . --check --render`. Do not include generated pages or bot configuration in the submission.
3. Open a draft pull request against main. Make corrections on the same branch. A maintainer checks the evidence, credits, scope and permission to publish. After merge, the publication workflow generates the card and page, creates or reuses its public Discord thread and publishes the link.
4. Ask a maintainer privately to verify the owner and connect a private team for ongoing work. No private access is granted by a public post, PR or application.

Existing hand-authored projects keep their original pages. Older record.json submissions remain research records and do not publish a page by themselves. Never run a contributor's code to review their claims.
