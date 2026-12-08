/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/crier.json`.
 */
export type Crier = {
  "address": "H4LQaHTtecbi9vJ5MCuEb4ZKJqfZFcsKGsP9utXgSd8r",
  "metadata": {
    "name": "crier",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Crier: every price call becomes a pm-AMM market, resolved permissionlessly from Pyth"
  },
  "instructions": [
    {
      "name": "copyClose",
      "discriminator": [
        48,
        237,
        12,
        124,
        0,
        158,
        212,
        21
      ],
      "accounts": [
        {
          "name": "follower",
          "writable": true,
          "signer": true,
          "relations": [
            "vault"
          ]
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  112,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "follower"
              },
              {
                "kind": "account",
                "path": "vault.caller",
                "account": "copyVault"
              }
            ]
          }
        },
        {
          "name": "trader",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  112,
                  121,
                  95,
                  116,
                  114,
                  97,
                  100,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "vault"
              }
            ]
          }
        },
        {
          "name": "traderUsdc",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "trader"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "config.collateral_mint",
                "account": "config"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "followerUsdc",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    },
    {
      "name": "copyDeposit",
      "discriminator": [
        180,
        249,
        128,
        56,
        4,
        198,
        210,
        201
      ],
      "accounts": [
        {
          "name": "follower",
          "signer": true,
          "relations": [
            "vault"
          ]
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "vault",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  112,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "follower"
              },
              {
                "kind": "account",
                "path": "vault.caller",
                "account": "copyVault"
              }
            ]
          }
        },
        {
          "name": "trader",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  112,
                  121,
                  95,
                  116,
                  114,
                  97,
                  100,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "vault"
              }
            ]
          }
        },
        {
          "name": "traderUsdc",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "trader"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "config.collateral_mint",
                "account": "config"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "followerUsdc",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "copyExecute",
      "discriminator": [
        19,
        170,
        136,
        154,
        32,
        169,
        145,
        141
      ],
      "accounts": [
        {
          "name": "executor",
          "docs": [
            "Anyone (the keeper); pays the position record and the trader's YES/NO accounts, refunded at settle."
          ],
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  112,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "vault.follower",
                "account": "copyVault"
              },
              {
                "kind": "account",
                "path": "vault.caller",
                "account": "copyVault"
              }
            ]
          }
        },
        {
          "name": "trader",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  112,
                  121,
                  95,
                  116,
                  114,
                  97,
                  100,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "vault"
              }
            ]
          }
        },
        {
          "name": "call",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  97,
                  108,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "call.pm_market",
                "account": "call"
              }
            ]
          }
        },
        {
          "name": "position",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  112,
                  121,
                  95,
                  112,
                  111,
                  115
                ]
              },
              {
                "kind": "account",
                "path": "vault"
              },
              {
                "kind": "account",
                "path": "call"
              }
            ]
          }
        },
        {
          "name": "market",
          "writable": true
        },
        {
          "name": "collateralMint"
        },
        {
          "name": "yesMint",
          "docs": [
            "Relation to the market checked by pm-AMM."
          ],
          "writable": true
        },
        {
          "name": "noMint",
          "writable": true
        },
        {
          "name": "pmVault",
          "writable": true
        },
        {
          "name": "traderUsdc",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "trader"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "collateralMint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "traderYes",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "trader"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "yesMint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "traderNo",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "trader"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "noMint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "daoUsdc",
          "writable": true
        },
        {
          "name": "creatorUsdc",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "pmAmmProgram",
          "address": "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"
        }
      ],
      "args": [
        {
          "name": "minOutput",
          "type": "u64"
        }
      ]
    },
    {
      "name": "copyOpen",
      "discriminator": [
        224,
        36,
        236,
        55,
        92,
        208,
        108,
        91
      ],
      "accounts": [
        {
          "name": "follower",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "caller"
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  112,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "follower"
              },
              {
                "kind": "account",
                "path": "caller"
              }
            ]
          }
        },
        {
          "name": "trader",
          "docs": [
            "Data-less signer of the copied swaps."
          ],
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  112,
                  121,
                  95,
                  116,
                  114,
                  97,
                  100,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "vault"
              }
            ]
          }
        },
        {
          "name": "traderUsdc",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "trader"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "collateralMint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "collateralMint"
        },
        {
          "name": "followerUsdc",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "amountPerCall",
          "type": "u64"
        },
        {
          "name": "maxOpen",
          "type": "u8"
        },
        {
          "name": "fade",
          "type": "bool"
        },
        {
          "name": "deposit",
          "type": "u64"
        }
      ]
    },
    {
      "name": "copySettle",
      "discriminator": [
        82,
        36,
        139,
        62,
        72,
        78,
        253,
        135
      ],
      "accounts": [
        {
          "name": "cranker",
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  112,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "vault.follower",
                "account": "copyVault"
              },
              {
                "kind": "account",
                "path": "vault.caller",
                "account": "copyVault"
              }
            ]
          }
        },
        {
          "name": "trader",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  112,
                  121,
                  95,
                  116,
                  114,
                  97,
                  100,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "vault"
              }
            ]
          }
        },
        {
          "name": "call",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  97,
                  108,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "call.pm_market",
                "account": "call"
              }
            ]
          }
        },
        {
          "name": "position",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  112,
                  121,
                  95,
                  112,
                  111,
                  115
                ]
              },
              {
                "kind": "account",
                "path": "vault"
              },
              {
                "kind": "account",
                "path": "call"
              }
            ]
          }
        },
        {
          "name": "payer",
          "writable": true
        },
        {
          "name": "market"
        },
        {
          "name": "collateralMint"
        },
        {
          "name": "yesMint",
          "writable": true
        },
        {
          "name": "noMint",
          "writable": true
        },
        {
          "name": "pmVault",
          "writable": true
        },
        {
          "name": "traderUsdc",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "trader"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "collateralMint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "traderYes",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "trader"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "yesMint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "traderNo",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "trader"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "noMint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "pmAmmProgram",
          "address": "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"
        }
      ],
      "args": []
    },
    {
      "name": "copyUpdate",
      "discriminator": [
        100,
        52,
        158,
        85,
        214,
        166,
        163,
        66
      ],
      "accounts": [
        {
          "name": "follower",
          "signer": true,
          "relations": [
            "vault"
          ]
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  112,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "follower"
              },
              {
                "kind": "account",
                "path": "vault.caller",
                "account": "copyVault"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "amountPerCall",
          "type": "u64"
        },
        {
          "name": "maxOpen",
          "type": "u8"
        },
        {
          "name": "fade",
          "type": "bool"
        },
        {
          "name": "active",
          "type": "bool"
        }
      ]
    },
    {
      "name": "copyWithdraw",
      "discriminator": [
        160,
        15,
        189,
        54,
        27,
        93,
        69,
        136
      ],
      "accounts": [
        {
          "name": "follower",
          "signer": true,
          "relations": [
            "vault"
          ]
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "vault",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  112,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "follower"
              },
              {
                "kind": "account",
                "path": "vault.caller",
                "account": "copyVault"
              }
            ]
          }
        },
        {
          "name": "trader",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  112,
                  121,
                  95,
                  116,
                  114,
                  97,
                  100,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "vault"
              }
            ]
          }
        },
        {
          "name": "traderUsdc",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "trader"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "config.collateral_mint",
                "account": "config"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "followerUsdc",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "createCall",
      "discriminator": [
        83,
        152,
        245,
        217,
        91,
        24,
        250,
        65
      ],
      "accounts": [
        {
          "name": "caller",
          "signer": true
        },
        {
          "name": "payer",
          "docs": [
            "Fee payer and rent payer (the relayer, or the caller itself)."
          ],
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "callerAuthority",
          "docs": [
            "Data-less, System-owned PDA: pm-AMM `market.authority` and rent payer."
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "caller"
              }
            ]
          }
        },
        {
          "name": "callerProfile",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "caller"
              }
            ]
          }
        },
        {
          "name": "call",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  97,
                  108,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "market"
              }
            ]
          }
        },
        {
          "name": "priceUpdate",
          "docs": [
            "Sponsor Pyth feed account (owner = Pyth Receiver, checked by Anchor)."
          ]
        },
        {
          "name": "market",
          "writable": true
        },
        {
          "name": "collateralMint"
        },
        {
          "name": "yesMint",
          "writable": true
        },
        {
          "name": "noMint",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true
        },
        {
          "name": "yesMetadata",
          "writable": true
        },
        {
          "name": "noMetadata",
          "writable": true
        },
        {
          "name": "tokenMetadataProgram"
        },
        {
          "name": "pmAmmProgram",
          "address": "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "rent",
          "address": "SysvarRent111111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "args",
          "type": {
            "defined": {
              "name": "createCallArgs"
            }
          }
        }
      ]
    },
    {
      "name": "initConfig",
      "discriminator": [
        23,
        235,
        115,
        232,
        168,
        96,
        1,
        231
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "params",
          "type": {
            "defined": {
              "name": "configParams"
            }
          }
        }
      ]
    },
    {
      "name": "markStale",
      "discriminator": [
        173,
        114,
        248,
        127,
        229,
        16,
        189,
        64
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "call",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  97,
                  108,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "call.pm_market",
                "account": "call"
              }
            ]
          }
        },
        {
          "name": "callerProfile",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "call.caller",
                "account": "call"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "resolveCall",
      "discriminator": [
        192,
        122,
        132,
        115,
        179,
        207,
        122,
        126
      ],
      "accounts": [
        {
          "name": "resolver",
          "docs": [
            "Anyone (keeper, winner, curious visitor). Only pays the tx fee."
          ],
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "call",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  97,
                  108,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "call.pm_market",
                "account": "call"
              }
            ]
          }
        },
        {
          "name": "callerProfile",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "call.caller",
                "account": "call"
              }
            ]
          }
        },
        {
          "name": "callerAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "call.caller",
                "account": "call"
              }
            ]
          }
        },
        {
          "name": "market",
          "writable": true
        },
        {
          "name": "priceUpdate",
          "docs": [
            "Sponsor Pyth feed account (owner = Pyth Receiver, checked by Anchor)."
          ]
        },
        {
          "name": "pmAmmProgram",
          "address": "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"
        }
      ],
      "args": []
    },
    {
      "name": "resolveCallExact",
      "docs": [
        "B4: permissionless, from the first Pyth price at or after `end_ts`; also settles Stale calls."
      ],
      "discriminator": [
        123,
        22,
        176,
        189,
        1,
        158,
        87,
        164
      ],
      "accounts": [
        {
          "name": "resolver",
          "docs": [
            "Anyone. Only pays the tx fee."
          ],
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "call",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  97,
                  108,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "call.pm_market",
                "account": "call"
              }
            ]
          }
        },
        {
          "name": "callerProfile",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "call.caller",
                "account": "call"
              }
            ]
          }
        },
        {
          "name": "callerAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "call.caller",
                "account": "call"
              }
            ]
          }
        },
        {
          "name": "market",
          "writable": true
        },
        {
          "name": "priceUpdate",
          "docs": [
            "Any `PriceUpdateV2` owned by the Pyth Receiver (Anchor checks the owner),",
            "e.g. a historical update posted for this resolution."
          ]
        },
        {
          "name": "pmAmmProgram",
          "address": "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"
        }
      ],
      "args": []
    },
    {
      "name": "setExactOnly",
      "discriminator": [
        188,
        75,
        14,
        25,
        28,
        244,
        204,
        52
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "exactOnly",
          "type": "bool"
        }
      ]
    },
    {
      "name": "setKeeper",
      "discriminator": [
        102,
        94,
        23,
        78,
        157,
        222,
        243,
        214
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "keeper",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "settleStake",
      "discriminator": [
        89,
        179,
        109,
        99,
        144,
        236,
        213,
        76
      ],
      "accounts": [
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "call",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  97,
                  108,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "call.pm_market",
                "account": "call"
              }
            ]
          }
        },
        {
          "name": "stake",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  97,
                  107,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "call"
              }
            ]
          }
        },
        {
          "name": "stakeVault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  97,
                  107,
                  101,
                  95,
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "call"
              }
            ]
          }
        },
        {
          "name": "caller",
          "writable": true
        },
        {
          "name": "callerUsdc",
          "writable": true
        },
        {
          "name": "treasuryUsdc",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    },
    {
      "name": "stakeOnCall",
      "discriminator": [
        238,
        236,
        33,
        44,
        85,
        97,
        236,
        98
      ],
      "accounts": [
        {
          "name": "caller",
          "docs": [
            "The call's caller; pays the rent of the stake record and vault."
          ],
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "call",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  97,
                  108,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "call.pm_market",
                "account": "call"
              }
            ]
          }
        },
        {
          "name": "stake",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  97,
                  107,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "call"
              }
            ]
          }
        },
        {
          "name": "stakeVault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  97,
                  107,
                  101,
                  95,
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "call"
              }
            ]
          }
        },
        {
          "name": "collateralMint"
        },
        {
          "name": "callerUsdc",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "updateConfig",
      "discriminator": [
        29,
        158,
        252,
        191,
        10,
        83,
        219,
        99
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true,
          "relations": [
            "config"
          ]
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "params",
          "type": {
            "defined": {
              "name": "configParams"
            }
          }
        }
      ]
    },
    {
      "name": "withdrawFees",
      "discriminator": [
        198,
        212,
        171,
        109,
        144,
        215,
        174,
        89
      ],
      "accounts": [
        {
          "name": "caller",
          "signer": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "callerProfile",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  102,
                  105,
                  108,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "caller"
              }
            ]
          }
        },
        {
          "name": "callerAuthority",
          "docs": [
            "Derived from the signer, so only the caller can move its own fees (FR-12)."
          ],
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "caller"
              }
            ]
          }
        },
        {
          "name": "authorityUsdc",
          "docs": [
            "Token account holding creator fees (owner = authority PDA; the app uses its ATA)."
          ],
          "writable": true
        },
        {
          "name": "callerUsdc",
          "writable": true
        },
        {
          "name": "treasuryUsdc",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    }
  ],
  "accounts": [
    {
      "name": "call",
      "discriminator": [
        62,
        231,
        169,
        58,
        154,
        150,
        83,
        196
      ]
    },
    {
      "name": "callerProfile",
      "discriminator": [
        227,
        195,
        212,
        150,
        197,
        88,
        242,
        21
      ]
    },
    {
      "name": "config",
      "discriminator": [
        155,
        12,
        170,
        224,
        30,
        250,
        204,
        130
      ]
    },
    {
      "name": "copyPosition",
      "discriminator": [
        251,
        49,
        172,
        183,
        224,
        211,
        207,
        224
      ]
    },
    {
      "name": "copyVault",
      "discriminator": [
        108,
        97,
        223,
        85,
        198,
        127,
        88,
        38
      ]
    },
    {
      "name": "stake",
      "discriminator": [
        150,
        197,
        176,
        29,
        55,
        132,
        112,
        149
      ]
    }
  ],
  "events": [
    {
      "name": "callCreated",
      "discriminator": [
        139,
        201,
        255,
        53,
        199,
        28,
        90,
        49
      ]
    },
    {
      "name": "callResolved",
      "discriminator": [
        14,
        158,
        191,
        12,
        236,
        76,
        7,
        76
      ]
    },
    {
      "name": "copyExecuted",
      "discriminator": [
        11,
        78,
        120,
        252,
        83,
        168,
        98,
        16
      ]
    },
    {
      "name": "feesWithdrawn",
      "discriminator": [
        234,
        15,
        0,
        119,
        148,
        241,
        40,
        21
      ]
    },
    {
      "name": "stakeAdded",
      "discriminator": [
        139,
        170,
        134,
        90,
        22,
        96,
        23,
        193
      ]
    },
    {
      "name": "stakeSettled",
      "discriminator": [
        171,
        53,
        105,
        171,
        142,
        65,
        236,
        232
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "stalePrice",
      "msg": "Pyth price is too old"
    },
    {
      "code": 6001,
      "name": "feedNotAllowed",
      "msg": "Feed is not in the allowlist"
    },
    {
      "code": 6002,
      "name": "wrongPriceAccount",
      "msg": "Price account is not the configured sponsor feed account"
    },
    {
      "code": 6003,
      "name": "endTooSoon",
      "msg": "Expiry is too soon (min 15 minutes)"
    },
    {
      "code": 6004,
      "name": "endTooFar",
      "msg": "Expiry is too far (max 30 days)"
    },
    {
      "code": 6005,
      "name": "targetOutOfBand",
      "msg": "Target must be within +/-50% of the current price"
    },
    {
      "code": 6006,
      "name": "tooManyOpenCalls",
      "msg": "Too many open calls for this caller"
    },
    {
      "code": 6007,
      "name": "badInitialPrice",
      "msg": "Initial price is out of range or inconsistent with the call"
    },
    {
      "code": 6008,
      "name": "notExpired",
      "msg": "Call has not expired yet"
    },
    {
      "code": 6009,
      "name": "alreadyResolved",
      "msg": "Call is already resolved"
    },
    {
      "code": 6010,
      "name": "feedMismatch",
      "msg": "Price update is for a different feed"
    },
    {
      "code": 6011,
      "name": "outsideWindow",
      "msg": "Price update is outside the resolution window"
    },
    {
      "code": 6012,
      "name": "insufficientVerification",
      "msg": "Price update is not fully verified"
    },
    {
      "code": 6013,
      "name": "notStale",
      "msg": "Call is not stale"
    },
    {
      "code": 6014,
      "name": "unauthorized",
      "msg": "unauthorized"
    },
    {
      "code": 6015,
      "name": "mathOverflow",
      "msg": "Arithmetic overflow"
    },
    {
      "code": 6016,
      "name": "invalidConfig",
      "msg": "Invalid config"
    },
    {
      "code": 6017,
      "name": "wrongCollateralMint",
      "msg": "Wrong collateral mint"
    },
    {
      "code": 6018,
      "name": "callStale",
      "msg": "Call is stale; use the stale path"
    },
    {
      "code": 6019,
      "name": "noFees",
      "msg": "No fees to withdraw"
    },
    {
      "code": 6020,
      "name": "invalidTarget",
      "msg": "Target price must be positive"
    },
    {
      "code": 6021,
      "name": "zeroAmount",
      "msg": "Amount must be positive"
    },
    {
      "code": 6022,
      "name": "stakeWindowClosed",
      "msg": "Stake window closed (first 10 minutes of the call)"
    },
    {
      "code": 6023,
      "name": "notSettled",
      "msg": "Call is not settled yet"
    },
    {
      "code": 6024,
      "name": "copyWindowClosed",
      "msg": "Copy window closed (first 10 minutes of the call)"
    },
    {
      "code": 6025,
      "name": "copyPaused",
      "msg": "Copy vault is paused"
    },
    {
      "code": 6026,
      "name": "copyTooManyOpen",
      "msg": "Too many open copied positions"
    },
    {
      "code": 6027,
      "name": "badCopySettings",
      "msg": "Invalid copy settings"
    },
    {
      "code": 6028,
      "name": "copyStillOpen",
      "msg": "Copy vault still has open positions"
    },
    {
      "code": 6029,
      "name": "wrongCaller",
      "msg": "Call belongs to another caller"
    },
    {
      "code": 6030,
      "name": "notFirstPriceAfterEnd",
      "msg": "Price update is not the first Pyth price at or after the call's end"
    },
    {
      "code": 6031,
      "name": "notCopyExecutor",
      "msg": "Only the keeper or the vault's follower can execute a copy"
    },
    {
      "code": 6032,
      "name": "exactResolutionOnly",
      "msg": "Only resolve_call_exact settles calls (exact_only is on)"
    }
  ],
  "types": [
    {
      "name": "call",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "caller",
            "type": "pubkey"
          },
          {
            "name": "pmMarket",
            "type": "pubkey"
          },
          {
            "name": "marketId",
            "type": "u64"
          },
          {
            "name": "feedId",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "direction",
            "type": {
              "defined": {
                "name": "direction"
              }
            }
          },
          {
            "name": "targetPrice",
            "type": "i64"
          },
          {
            "name": "targetExpo",
            "type": "i32"
          },
          {
            "name": "createdPrice",
            "type": "i64"
          },
          {
            "name": "createdExpo",
            "type": "i32"
          },
          {
            "name": "createdPublishTime",
            "type": "i64"
          },
          {
            "name": "createdTs",
            "type": "i64"
          },
          {
            "name": "endTs",
            "type": "i64"
          },
          {
            "name": "initialPriceBps",
            "type": "u16"
          },
          {
            "name": "status",
            "type": {
              "defined": {
                "name": "callStatus"
              }
            }
          },
          {
            "name": "outcome",
            "type": {
              "defined": {
                "name": "outcome"
              }
            }
          },
          {
            "name": "resolvedPrice",
            "type": "i64"
          },
          {
            "name": "resolvedExpo",
            "type": "i32"
          },
          {
            "name": "resolvedPublishTime",
            "type": "i64"
          },
          {
            "name": "adminResolved",
            "type": "bool"
          },
          {
            "name": "thesisHash",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "callCreated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "call",
            "type": "pubkey"
          },
          {
            "name": "caller",
            "type": "pubkey"
          },
          {
            "name": "pmMarket",
            "type": "pubkey"
          },
          {
            "name": "feedId",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "direction",
            "type": {
              "defined": {
                "name": "direction"
              }
            }
          },
          {
            "name": "targetPrice",
            "type": "i64"
          },
          {
            "name": "targetExpo",
            "type": "i32"
          },
          {
            "name": "createdPrice",
            "type": "i64"
          },
          {
            "name": "createdExpo",
            "type": "i32"
          },
          {
            "name": "endTs",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "callResolved",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "call",
            "type": "pubkey"
          },
          {
            "name": "caller",
            "type": "pubkey"
          },
          {
            "name": "outcome",
            "type": {
              "defined": {
                "name": "outcome"
              }
            }
          },
          {
            "name": "resolvedPrice",
            "type": "i64"
          },
          {
            "name": "resolvedExpo",
            "type": "i32"
          },
          {
            "name": "publishTime",
            "type": "i64"
          },
          {
            "name": "adminResolved",
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "callStatus",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "open"
          },
          {
            "name": "resolved"
          },
          {
            "name": "stale"
          }
        ]
      }
    },
    {
      "name": "callerProfile",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "caller",
            "type": "pubkey"
          },
          {
            "name": "callsTotal",
            "type": "u32"
          },
          {
            "name": "callsWon",
            "type": "u32"
          },
          {
            "name": "callsLost",
            "type": "u32"
          },
          {
            "name": "callsAdminResolved",
            "docs": [
              "Stale calls settled by the admin; not counted as won or lost."
            ],
            "type": "u32"
          },
          {
            "name": "openCalls",
            "type": "u16"
          },
          {
            "name": "feesWithdrawn",
            "type": "u64"
          },
          {
            "name": "createdTs",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "config",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "admin",
            "type": "pubkey"
          },
          {
            "name": "treasury",
            "type": "pubkey"
          },
          {
            "name": "collateralMint",
            "docs": [
              "Collateral mint every Crier market must use (mUSDC on devnet)."
            ],
            "type": "pubkey"
          },
          {
            "name": "feeSplitBps",
            "docs": [
              "Treasury share of creator fees, in bps (2000 = 20%)."
            ],
            "type": "u16"
          },
          {
            "name": "maxCreateAge",
            "docs": [
              "Max age of the Pyth price used at call creation, in seconds."
            ],
            "type": "i64"
          },
          {
            "name": "voidAfter",
            "docs": [
              "Seconds after `end_ts` without a valid update before a call can be marked Stale."
            ],
            "type": "i64"
          },
          {
            "name": "maxOpenCalls",
            "type": "u16"
          },
          {
            "name": "feeds",
            "type": {
              "vec": {
                "defined": {
                  "name": "feedEntry"
                }
              }
            }
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "keeper",
            "docs": [
              "B3: the only wallet besides a vault's follower that may run `copy_execute`",
              "(set by `set_keeper`). Appended last: older Config accounts have spare",
              "zeroed space here, since `feeds` is far below MAX_FEEDS."
            ],
            "type": "pubkey"
          },
          {
            "name": "exactOnly",
            "docs": [
              "B8: when true, `resolve_call` (sponsor feed, any price inside the window,",
              "so the resolver can pick between updates) is refused and only",
              "`resolve_call_exact` (the unique first price after end_ts) settles calls."
            ],
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "configParams",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "treasury",
            "type": "pubkey"
          },
          {
            "name": "collateralMint",
            "type": "pubkey"
          },
          {
            "name": "feeSplitBps",
            "type": "u16"
          },
          {
            "name": "maxCreateAge",
            "type": "i64"
          },
          {
            "name": "voidAfter",
            "type": "i64"
          },
          {
            "name": "maxOpenCalls",
            "type": "u16"
          },
          {
            "name": "feeds",
            "type": {
              "vec": {
                "defined": {
                  "name": "feedEntry"
                }
              }
            }
          }
        ]
      }
    },
    {
      "name": "copyExecuted",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "vault",
            "type": "pubkey"
          },
          {
            "name": "call",
            "type": "pubkey"
          },
          {
            "name": "amountIn",
            "type": "u64"
          },
          {
            "name": "fade",
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "copyPosition",
      "docs": [
        "D2: one copied call; its existence stops a second execution for the same call."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "vault",
            "type": "pubkey"
          },
          {
            "name": "call",
            "type": "pubkey"
          },
          {
            "name": "market",
            "type": "pubkey"
          },
          {
            "name": "payer",
            "docs": [
              "Paid the rent of this record and the trader's YES/NO accounts; refunded at settle."
            ],
            "type": "pubkey"
          },
          {
            "name": "amountIn",
            "type": "u64"
          },
          {
            "name": "createdTs",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "copyVault",
      "docs": [
        "D2: a follower's standing order to back (or fade) every new call of one caller."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "follower",
            "type": "pubkey"
          },
          {
            "name": "caller",
            "type": "pubkey"
          },
          {
            "name": "amountPerCall",
            "docs": [
              "mUSDC (raw) spent on each copied call."
            ],
            "type": "u64"
          },
          {
            "name": "maxOpen",
            "docs": [
              "1..=COPY_MAX_OPEN copied positions not yet settled."
            ],
            "type": "u8"
          },
          {
            "name": "open",
            "type": "u8"
          },
          {
            "name": "fade",
            "docs": [
              "false = Back (buy YES), true = Fade (buy NO)."
            ],
            "type": "bool"
          },
          {
            "name": "active",
            "type": "bool"
          },
          {
            "name": "executed",
            "type": "u32"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "traderBump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "createCallArgs",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "marketId",
            "type": "u64"
          },
          {
            "name": "feedId",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "direction",
            "type": {
              "defined": {
                "name": "direction"
              }
            }
          },
          {
            "name": "targetPrice",
            "type": "i64"
          },
          {
            "name": "targetExpo",
            "type": "i32"
          },
          {
            "name": "endTs",
            "type": "i64"
          },
          {
            "name": "initialPriceBps",
            "docs": [
              "Fair YES price at creation, computed off-chain (spec §4.4)."
            ],
            "type": "u16"
          },
          {
            "name": "name",
            "docs": [
              "pm-AMM market name (1–64 bytes)."
            ],
            "type": "string"
          },
          {
            "name": "thesisHash",
            "docs": [
              "SHA-256 of the caller's optional thesis text (zeros if none)."
            ],
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          }
        ]
      }
    },
    {
      "name": "direction",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "above"
          },
          {
            "name": "below"
          }
        ]
      }
    },
    {
      "name": "feedEntry",
      "docs": [
        "One allowlisted Pyth feed and the sponsor `PriceUpdateV2` account that carries it."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "feedId",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "symbol",
            "docs": [
              "ASCII, zero padded (e.g. \"SOL\")."
            ],
            "type": {
              "array": [
                "u8",
                8
              ]
            }
          },
          {
            "name": "priceAccount",
            "docs": [
              "Sponsor price feed account (owned by the Pyth Receiver)."
            ],
            "type": "pubkey"
          },
          {
            "name": "sigmaBps",
            "docs": [
              "Annualized volatility in bps, used off-chain for the fair initial price."
            ],
            "type": "u32"
          },
          {
            "name": "maxPublishDelay",
            "docs": [
              "Resolution window length after `end_ts`, in seconds."
            ],
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "feesWithdrawn",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "caller",
            "type": "pubkey"
          },
          {
            "name": "toCaller",
            "type": "u64"
          },
          {
            "name": "toTreasury",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "outcome",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "pending"
          },
          {
            "name": "yes"
          },
          {
            "name": "no"
          }
        ]
      }
    },
    {
      "name": "priceFeedMessage",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "feedId",
            "docs": [
              "`FeedId` but avoid the type alias because of compatibility issues with Anchor's `idl-build` feature."
            ],
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "price",
            "type": "i64"
          },
          {
            "name": "conf",
            "type": "u64"
          },
          {
            "name": "exponent",
            "type": "i32"
          },
          {
            "name": "publishTime",
            "docs": [
              "The timestamp of this price update in seconds"
            ],
            "type": "i64"
          },
          {
            "name": "prevPublishTime",
            "docs": [
              "The timestamp of the previous price update. This field is intended to allow users to",
              "identify the single unique price update for any moment in time:",
              "for any time t, the unique update is the one such that prev_publish_time < t <= publish_time.",
              "",
              "Note that there may not be such an update while we are migrating to the new message-sending logic,",
              "as some price updates on pythnet may not be sent to other chains (because the message-sending",
              "logic may not have triggered). We can solve this problem by making the message-sending mandatory",
              "(which we can do once publishers have migrated over).",
              "",
              "Additionally, this field may be equal to publish_time if the message is sent on a slot where",
              "where the aggregation was unsuccesful. This problem will go away once all publishers have",
              "migrated over to a recent version of pyth-agent."
            ],
            "type": "i64"
          },
          {
            "name": "emaPrice",
            "type": "i64"
          },
          {
            "name": "emaConf",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "priceUpdateV2",
      "docs": [
        "A price update account. This account is used by the Pyth Receiver program to store a verified price update from a Pyth price feed.",
        "It contains:",
        "- `write_authority`: The write authority for this account. This authority can close this account to reclaim rent or update the account to contain a different price update.",
        "- `verification_level`: The [`VerificationLevel`] of this price update. This represents how many Wormhole guardian signatures have been verified for this price update.",
        "- `price_message`: The actual price update.",
        "- `posted_slot`: The slot at which this price update was posted."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "writeAuthority",
            "type": "pubkey"
          },
          {
            "name": "verificationLevel",
            "type": {
              "defined": {
                "name": "verificationLevel"
              }
            }
          },
          {
            "name": "priceMessage",
            "type": {
              "defined": {
                "name": "priceFeedMessage"
              }
            }
          },
          {
            "name": "postedSlot",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "stake",
      "docs": [
        "B1 stage 2: mUSDC a caller locked on its own call until it settles."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "call",
            "type": "pubkey"
          },
          {
            "name": "caller",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "createdTs",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "vaultBump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "stakeAdded",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "call",
            "type": "pubkey"
          },
          {
            "name": "caller",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "total",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "stakeSettled",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "call",
            "type": "pubkey"
          },
          {
            "name": "caller",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "returned",
            "docs": [
              "true: back to the caller (won, or stale/admin-settled); false: to the treasury."
            ],
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "verificationLevel",
      "docs": [
        "Pyth price updates are bridged to all blockchains via Wormhole.",
        "Using the price updates on another chain requires verifying the signatures of the Wormhole guardians.",
        "The usual process is to check the signatures for two thirds of the total number of guardians, but this can be cumbersome on Solana because of the transaction size limits,",
        "so we also allow for partial verification.",
        "",
        "This enum represents how much a price update has been verified:",
        "- If `Full`, we have verified the signatures for two thirds of the current guardians.",
        "- If `Partial`, only `num_signatures` guardian signatures have been checked.",
        "",
        "# Warning",
        "Using partially verified price updates is dangerous, as it lowers the threshold of guardians that need to collude to produce a malicious price update."
      ],
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "partial",
            "fields": [
              {
                "name": "numSignatures",
                "type": "u8"
              }
            ]
          },
          {
            "name": "full"
          }
        ]
      }
    }
  ]
};
