---
title: Rotating SSH Keys
date: 2016-02-15T12:00:00Z
updated: 2027-01-01T15:28:00Z
layout: post
tags:
  - post
  - code
has: code
category: code
permalink: "{{ category }}/{{ title | slug }}/index.html"
meta: "Creating and wrangling your SSH keys."
---

**January 2027 update:** This post still uses RSA 4096 keys, but that’s no longer the obvious choice. GitHub now recommends ECDSA P-384 for new keys, with RSA 4096 as the fallback. I’m using RSA 4096 because 1Password doesn’t support ECDSA keys yet. See [Which key type should you use?](#which-key-type)

Rotating your SSH keys every once in a while is good digital hygiene.

Today, I rotated my SSH keys and configured GitHub to use these new keys. There were a few hangups along the way, but it was worth the trouble. Here’s the process:

## Make a backup

Copy your existing SSH folder to a temporary folder for safekeeping.

```sh
cp -a ~/.ssh ~/ssh-backup
```

## Create a strong passphrase

Generate a strong passphrase for your new SSH key. I use [1Password](https://1password.com/) to generate and store a nice, long passphrase. The [1Password online password generator](https://1password.com/password-generator) is handy for this, too.

## Create a new key pair

Create your new SSH key pair. When prompted, enter the passphrase you generated earlier.

```sh
ssh-keygen -t rsa -b 4096 -f ~/.ssh/id_rsa -C "comment"
```

If you already have a key named `id_rsa`, `ssh-keygen` asks before overwriting it. If you say yes, your old key will only exist in the backup folder. To keep both keys in place for now, use a different file name, such as `id_rsa_2027`, here and in the steps below.

## Change permissions

`ssh-keygen` normally sets the private key to 600 (user read+write only) and the public key to 644 (user read+write, group read, world read). SSH may refuse to use a private key if its permissions are too loose. To set both files to 600:

```sh
chmod 600 ~/.ssh/id_rsa ~/.ssh/id_rsa.pub
```

## Add new key to SSH agent and macOS Keychain

macOS normally runs an SSH agent for you. If yours isn’t running, start it with:

```sh
eval "$(ssh-agent -s)"
```

To add your new private key to the SSH agent and save its passphrase in the macOS [Keychain](<https://en.wikipedia.org/wiki/Keychain_(software)>), run:

```sh
ssh-add --apple-use-keychain ~/.ssh/id_rsa
```

## Add new key to GitHub

Add the public key to your GitHub account by following [these instructions from GitHub](https://docs.github.com/articles/adding-a-new-ssh-key-to-your-github-account). You’ll copy your key to your clipboard using:

```sh
pbcopy < ~/.ssh/id_rsa.pub
```

In the event that `pbcopy` isn’t available, print the public key to the console for copy/pasting with:

```sh
cat ~/.ssh/id_rsa.pub
```

Then you’ll be able to paste the key into your [GitHub SSH Key page](https://github.com/settings/keys) to enable your new key.

While you’re there, it’s a good opportunity to review any other SSH keys you have in GitHub. Rotate or remove as needed, but keep the key you’re replacing until you’ve tested the new one.

## Test new key’s access to GitHub

Verify you can log in to GitHub with the new SSH key. This command ignores your SSH config file and any other keys in your agent, so it only tests the new key.

```sh
ssh -F /dev/null -T -o IdentitiesOnly=yes -i ~/.ssh/id_rsa git@github.com
```

If the key works, you’ll see a message confirming authentication (and that GitHub doesn’t allow shell access).

If `~/.ssh/config` mentions your old key, update it to use the new one.

## Remove your old key and backup folder

The backup folder you created at the start of this process holds your old SSH keys. Hang onto the backup until you confirm that the services you connect to over SSH are working with your new key.

Then finish the rotation:

1. Remove your old key from GitHub and any other services.
2. Delete the old key files from `~/.ssh`, unless your new key already replaced them.
3. Delete the backup folder.

<h2 id="which-key-type" tabindex="-1">Which key type should you use?</h2>

It depends on where you store your key and which services you connect to:

- RSA 4096 works with GitHub and 1Password. Keys are larger and slower than the other options, but you’re unlikely to notice.
- ECDSA P-384 is [GitHub’s first choice for new keys](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/generating-a-new-ssh-key-and-adding-it-to-the-ssh-agent). Use it if you don’t need to store your key in 1Password, which [only supports Ed25519 and RSA keys](https://www.1password.dev/ssh/manage-keys) for now.
- Ed25519 still works with GitHub and 1Password, but I wouldn’t choose it for a new key.

To create an ECDSA P-384 key instead, use this command and change `id_rsa` to `id_ecdsa` in the other steps:

```sh
ssh-keygen -t ecdsa -b 384 -f ~/.ssh/id_ecdsa -C "comment"
```

### Already using Ed25519?

Consider replacing your key soon. In December 2026, the [NSA urged a faster move to post-quantum cryptography](https://www.nsa.gov/Press-Room/Press-Releases-Statements/Press-Release-View/Article/4662430/nsa-advises-immediate-transition-to-post-quantum-cryptography-to-protect-nation/). One cryptographer’s [analysis of the NSA advisory](https://words.filippo.io/nsa-advisory/) concludes that 256-bit curves, including Ed25519, are likely weaker than we thought. Others disagree, and nobody has publicly shown a practical break.

## What about post-quantum keys?

None of the key types above are post-quantum, so treat them as a stopgap. SSH uses public-key cryptography in 3 places that quantum computers could eventually break:

- Key exchange protects your traffic. GitHub supports post-quantum key exchange, and recent versions of OpenSSH use it automatically.
- Host keys prove you’re connecting to the right server. The server’s owner manages these, so they aren’t part of this process.
- Login keys prove who you are. OpenSSH 10.6 and later support a post-quantum type called `mldsa44-ed25519`, but GitHub doesn’t accept it yet (as of January 2027).

To check your key exchange with GitHub, run:

```sh
ssh -v -T git@github.com 2>&1 | grep "kex: algorithm"
```

Look for `mlkem768` or `sntrup761` in the result.

Plan to rotate again when GitHub and your other tools support post-quantum login keys.

Happy SSH’ing!
