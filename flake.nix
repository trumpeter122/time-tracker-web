{
  description = "ttckr-web: a web interface for tracking time in plain-text CSV files";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin" ];
      forAllSystems = f: nixpkgs.lib.genAttrs systems f;
    in
    {
      packages = forAllSystems (system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
          frontend = pkgs.buildNpmPackage {
            pname = "ttckr-web-frontend";
            version = "0.1.0";
            src = ./frontend;
            npmDepsHash = "sha256-CgP5EQFVemDXBZ9m3mJOqXNMIom1IU1MAXo2hOM6i9Y=";
            installPhase = "cp -r dist $out";
          };
        in {
          inherit frontend;
          default = pkgs.rustPlatform.buildRustPackage {
            pname = "ttckr-web";
            version = "0.1.0";
            src = pkgs.lib.cleanSourceWith {
              src = ./.;
              filter = path: type: !(pkgs.lib.hasInfix "/frontend/" path) || pkgs.lib.hasSuffix "/frontend" path;
            };
            cargoLock.lockFile = ./Cargo.lock;
            preBuild = "rm -rf frontend/dist && mkdir -p frontend && cp -r ${frontend} frontend/dist";
          };
        });

      devShells = forAllSystems (system:
        let pkgs = nixpkgs.legacyPackages.${system};
        in {
          default = pkgs.mkShell {
            packages = [ pkgs.cargo pkgs.rustc pkgs.rust-analyzer pkgs.clippy pkgs.rustfmt pkgs.nodejs ];
          };
        });
    };
}
