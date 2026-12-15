# Town of Provincetown employee policy for developing public code

**Discussion draft 0.2 · December 15, 2026 · No effective date**

This proposal has no effect until the Town adopts it. The roles and approvals below are proposed assignments. See [Decisions before adoption](#decisions-before-adoption) for unresolved questions.

## 1. Purpose and scope

The Town encourages employees to share software that helps residents, other departments and other municipalities. Employees must obtain authorization before making Town work public, protect the information entrusted to them and leave the Town able to maintain the work when staff change.

This policy covers employees who write, commission, review, publish or maintain software as part of Town business. It includes scripts, spreadsheets with macros, automations, configuration, tests and documentation. It also covers contributions to projects run by others. The same rules apply when an employee works remotely, uses a personal device or uses an AI tool.

**Public code** means software whose source anyone can inspect. A license specifies what others may do with it. Employees may describe a project as open source only after verifying that its license permits open source use, modification and redistribution.

Independent personal projects outside Town duties that use no Town resources or nonpublic information fall outside this policy. Employees must still follow applicable ethics and outside employment rules. Ask your supervisor before proceeding if the boundary is unclear.

## 2. Before work begins

1. **The employee** submits a short project record to the department head. Describe the public need, existing tools considered, expected staff time and costs, proposed collaborators, data involved and who will maintain the work. For a small contribution to another project, a link and a brief description may suffice.
2. **The department head** approves the scope and use of staff time in writing, names a maintainer and identifies who can take over. Obtain any required purchasing and spending approvals before committing funds, accepting paid services or agreeing to terms on the Town’s behalf.
3. **The Town’s designated IT lead** approves the development tools, accounts, storage and access. Begin in a restricted Town workspace unless an existing written authorization covers public development of this work.
4. **The maintainer** keeps the record and approvals in a Town-controlled location. Return for review before expanding the purpose, handling a new category of data, changing the license or taking on new service obligations.

Before commissioning custom work, the department head must consult the Town’s procurement official. Specify in the solicitation and contract what the Town must receive, including source files, tests, documentation, rights to publish and modify the work, and instructions for transferring maintenance. Identify any required third-party services and recurring costs. Before accepting delivery, have someone other than the supplier follow the instructions and run the tests in a Town-controlled environment.

Approval to develop software does not authorize its publication, installation on Town systems or operation for another municipality. Each decision must be recorded separately.

## 3. Employee conduct and control of Town work

- Use Town-managed accounts for Town projects. Enable multifactor authentication, use individual credentials and grant only the access each person needs. Keep repository administration, domain registration, billing and account recovery under Town control.
- Use approved work time and resources for the authorized public purpose. Do not direct Town opportunities to a personal business, use privileged access for private gain or imply Town endorsement of outside work.
- If you or someone close to you could benefit financially from a project decision, pause your participation in that decision. Notify your supervisor and seek ethics guidance through Town Counsel or the Massachusetts State Ethics Commission before proceeding. Complete any required disclosures or recusals.
- Do not promise support, accept a contributor agreement, change licensing terms or grant rights on behalf of the Town without delegated authority. Refer requests for paid customization or hosting to the department head.

## 4. Daily development practices

**Protect data before sharing anything.** Use invented examples and test records. Keep credentials, resident and employee records, payment information, private reports and sensitive system details out of public code, issue reports, logs, screenshots and build output. Review file history as well as the current files. A public branch or proposed change can be visible before anyone approves it.

**Use approved tools.** Store secrets in the approved secure location. Submit only information authorized for the tool and its provider, including when using an AI assistant. Check generated work for errors, security problems and licensing concerns. The employee submitting it remains responsible for the result.

**Show which rules the software implements.** When code calculates fees, sets deadlines, ranks applications or determines eligibility, include the governing rule, its source and effective date alongside the code. Link to the official text where available. If the source is restricted, keep it in the Town record and publish only a cleared explanation. The responsible department must confirm the interpretation in writing before release. If the rule is unclear, pause that change and ask the department to resolve it. Employees may not settle a policy question by choosing a software default.

**Test the rule.** Add automated tests using examples the department has confirmed. For a fee change, test transactions immediately before and on the effective date and check any exemptions. Update the rule, examples, tests and code together when the policy changes.

**Plan for reuse.** Keep local settings such as department names and fee schedules separate from shared logic where practical. Document required services, data formats and export steps. Prefer open standards and provide sample settings that work without access to Town accounts or records.

**Make changes reviewable.** Explain the need, limit each change to that purpose and record how it was tested. Check affected permissions, accessibility and failure cases. For example, a change to a permit form should include a keyboard-only test and a check that one applicant cannot see another applicant’s record.

**Work with contributors.** Give volunteers and contractors written instructions on confidentiality, access and contribution terms before granting access. Verify the Town’s rights to use and distribute their work. Review outside submissions before running them with Town privileges or accepting them. Route sensitive reports to the private reporting channel.

## 5. Publication and release procedure

### First publication or a change in scope

The maintainer prepares a release record using the form below. Before the first public upload, including a public fork or submission to an outside project, obtain and record these decisions.

| Reviewer | Decision |
| --- | --- |
| Department head | Confirm the public purpose, scope, staffing and maintenance commitment. |
| IT lead | Check the proposed public files, history and attachments for sensitive material. Confirm security checks, access controls and a private reporting channel. |
| Town Counsel or authorized legal reviewer | Confirm rights in employee, volunteer and third-party work. Identify required notices, applicable contribution terms and acceptable license options. |
| Town Manager or authorized designee | Approve the publication location, license or contribution terms, and the limits of ongoing public development. |

The maintainer publishes only the approved material. Include the license and required notices, purpose, setup and testing instructions, accessibility information, support limits and a private way to report security concerns. For outside projects, follow the approved contribution terms and retain a link to the submission.

### What the public should find

For each Town-managed project, the maintainer must keep the following information current in the repository. A small project may use a single README with links.

- Explain in plain language who the software serves, what it does and which public rules it implements.
- Identify the current version, whether it is ready for operational use, known limitations and what changed since the last release. Label prototypes clearly.
- Explain how residents and other municipalities can suggest improvements, including a way to give feedback without a code hosting account. Name the role that sets priorities and describe how contributors can submit code, tests or documentation.
- Publish a brief reason when declining a contribution. Communicate privately when the reason involves sensitive information.

### Routine changes

Within the approved scope, the employee checks for sensitive content **before the first public push**. A second qualified person checks the code, governing rules, tests and documentation together. Required automated checks must pass and the reviewer must approve before the maintainer merges the change. The maintainer records the review and release version. A standing authorization may cover repeated changes within its stated limits. If a change could reveal a vulnerability, use a restricted review process until IT clears publication.

### Deployment

Before activating a change in a live Town service, the service owner and IT lead must approve the deployment under the Town’s change procedures. Record the version, verification steps, recovery plan and person responsible for confirming the service works afterward. Obtain separate written authority and applicable agreements before operating a service for another organization.

## 6. Incidents and records

**Report a suspected exposure or compromise immediately.** Stop further sharing and contact IT and your supervisor through a private Town channel. Give the time, location and type of information involved. Do not paste the exposed information into a ticket or public discussion. Preserve evidence securely. IT coordinates containment, credential replacement, recovery and any required notifications with the appropriate Town officials.

**Keep the decision history.** Preserve project approvals, contributions, reviews, release records and relevant communications in Town-controlled systems under applicable Massachusetts municipal retention schedules and legal holds. Capture records from outside platforms before access ends. Coordinate removal of sensitive public material with IT and the records custodian so evidence is preserved.

Refer public records requests promptly to the Town’s Records Access Officer. Repository visibility alone does not determine whether a record must be disclosed or may be withheld. Do not independently delete, withhold or publish records in response to a request.

## 7. Maintenance, handoff and exceptions

- The maintainer reviews access and dependencies at least quarterly, monitors security reports and records fixes or unresolved risks. Escalate unsupported software or insufficient staffing to the department head.
- When someone leaves or changes roles, the supervisor arranges a handoff of code, documentation, open issues and account recovery. IT removes unneeded access promptly. If no maintainer remains, the department head and IT decide whether to suspend, transfer or retire the service.
- On retirement, publish the support end date where users will see it, preserve required records, revoke unused access and archive the project with its license and notices.
- Request exceptions in writing before departing from a rule. State the reason, risk, alternate protections, responsible person and expiration date. The Town Manager or designee records the decision after consulting IT and, where appropriate, Town Counsel. An exception cannot waive law or binding agreements.
- Supervisors refer suspected violations to the appropriate Town officials under existing personnel procedures and applicable collective bargaining agreements.

## Project and release record

Copy this form into the Town’s approved records system. Keep sensitive details in restricted records. Link to existing approvals or test results to avoid duplicating work.

| Field | Entry |
| --- | --- |
| Project and purpose | Name, department, public benefit, alternatives considered |
| People and resources | Sponsor, maintainer, backup, contributors, time, costs and funding approval |
| Work environment | Repository, approved tools, data categories and access owner |
| Governing rules, if applicable | Official source, effective date, department confirmation and links to test examples |
| Rights and terms | Contribution rights, license decision, third-party notices and supporting records |
| Publication | Approved location, scope of routine changes, reviewers, decisions and dates |
| Release evidence | Version, readiness for use, change summary, tests, accessibility checks, independent review and private reporting contact |
| Live service, if applicable | Service owner, deployment approval, recovery steps and verification result |
| Continuity | Records location, next review date, exceptions and expiration dates |

## Decisions before adoption

1. **Town administration and personnel staff** should confirm the adopting authority, delegated roles, reporting contacts, labor review and effective date. Identify who reviews the policy annually.
2. **Town Counsel** should confirm ownership and licensing procedures, including how to document prior contributions and whether to approve a standard license. This draft selects no license.
3. **IT and the Records Access Officer** should identify approved tools, private incident contacts, the records location and applicable retention schedules. Set a review deadline for projects already public when the policy takes effect.
4. **Department heads** should test the procedure against a small script and a live public service. Confirm that staff can obtain independent review and arrange backup coverage.
5. **Town administration and IT** should decide whether approved projects should develop in public by default. This draft requires written authorization before the first public upload and allows standing approval for routine work.

### Foundation for Public Code guidance

This draft draws on selected practices from the [Foundation for Public Code](https://github.com/orgs/publiccodenet/repositories). It does not claim compliance with the full Standard. The Town retains its own approval process for publication and licensing.

| Source | Application in this draft |
| --- | --- |
| [Standard for Public Code, version 0.8.0](https://github.com/publiccodenet/standard) | Sections 4 and 5 connect policy to code, require review and testing, and explain release readiness and reuse. |
| [Repository template](https://github.com/publiccodenet/repository-template) and [product steering template](https://github.com/publiccodenet/product-steering) | Section 5 gives maintainers a checklist for explaining the project and inviting public input. |
| [Process Code for Software Procurement](https://github.com/publiccodenet/process-code-software-procurement) | Section 2 proposes contract and acceptance checks for commissioned work. Town procurement rules govern purchasing decisions. |

### Massachusetts references for review

- [Public records access, M.G.L. c. 66, § 10](https://malegislature.gov/Laws/GeneralLaws/PartI/TitleX/Chapter66/Section10)
- [Definition of public records and exemptions, M.G.L. c. 4, § 7, clause 26](https://malegislature.gov/Laws/GeneralLaws/PartI/TitleI/Chapter4/Section7)
- [Conflict of interest law, M.G.L. c. 268A](https://malegislature.gov/Laws/GeneralLaws/PartIV/TitleI/Chapter268A)
