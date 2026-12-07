#!/usr/bin/env bash
# Signing credentials for Qads Content Credentials (lib/qads/provenance/c2pa.ts, CLAUDE.md §13zc):
# our own root CA — its key is deleted as soon as it has signed — and a 10-year signing certificate
# with the C2PA signer profile (P-256, digitalSignature, emailProtection, CA:FALSE, key ids).
# Writes the two Vercel env values as one-line base64 files: QADS_C2PA_CERT.txt, QADS_C2PA_KEY.txt.
#
#   scripts/qads-c2pa-cert.sh <new output dir>
#
# The key never goes into git. Delete the directory once the values are in Vercel.
set -euo pipefail
out="${1:?usage: scripts/qads-c2pa-cert.sh <new output dir>}"
[ -e "$out" ] && { echo "$out already exists" >&2; exit 1; }
mkdir -m 700 -p "$out"
cd "$out"
umask 077
cat > ext.cnf <<'CNF'
[ca]
basicConstraints = critical, CA:TRUE
keyUsage = critical, keyCertSign, cRLSign
subjectKeyIdentifier = hash
[leaf]
basicConstraints = critical, CA:FALSE
keyUsage = critical, digitalSignature
extendedKeyUsage = emailProtection
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid,issuer
CNF
openssl ecparam -name prime256v1 -genkey -noout -out ca.key
openssl req -x509 -new -key ca.key -subj "/CN=Qads Content Credentials Root/O=AssetraDigital/C=CZ" \
  -days 7305 -sha256 -extensions ca -config ext.cnf -out ca.pem
openssl ecparam -name prime256v1 -genkey -noout -out leaf.ec
openssl pkcs8 -topk8 -nocrypt -in leaf.ec -out signing-key.pem
openssl req -new -key signing-key.pem -subj "/CN=Qads/O=AssetraDigital/C=CZ" -out leaf.csr
openssl x509 -req -in leaf.csr -CA ca.pem -CAkey ca.key -CAcreateserial -days 3652 -sha256 \
  -extfile ext.cnf -extensions leaf -out leaf.pem
cat leaf.pem ca.pem > signing-cert-chain.pem
rm -f ca.key ca.srl leaf.ec leaf.csr ext.cnf leaf.pem
base64 < signing-cert-chain.pem | tr -d '\n' > QADS_C2PA_CERT.txt
base64 < signing-key.pem | tr -d '\n' > QADS_C2PA_KEY.txt
echo "Done: $out/QADS_C2PA_CERT.txt and $out/QADS_C2PA_KEY.txt (paste into Vercel, then delete $out)"
