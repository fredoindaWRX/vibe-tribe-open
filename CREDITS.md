# Credits and third-party licenses

Checked on 5 December 2026 against the working tree, `package-lock.json`, installed package notices and the linked upstream sources. Keep this file and `LICENSES/` with the source handover and distributed copies that require notices. Third-party material retains its own license; the project handover does not assign ownership of that material.

## Characters and environment light

All earlier character files (Mixamo Xbot and Michelle, Ready Player Me) and the unsourced `sky.hdr` were removed on 5 December 2026 and replaced with the CC0 assets below, so nothing in the shipped app needs a licence beyond what is listed here.

| File | Source | Licence |
| --- | --- | --- |
| `public/assets/avatars/person_m.glb`, `person_f.glb` | Superhero Male / Female base bodies with the Simple Parted and Buns hairstyles from [Universal Base Characters (Standard)](https://quaternius.itch.io/universal-base-characters) by [Quaternius](https://quaternius.com). Repacked with Blender (textures 1024 px JPEG, hair skinned to the body's rig); the clothes and clay look are painted at runtime in `public/js/people.js`. | CC0 1.0 |
| `public/assets/avatars/person_anims.glb` | Nine clips (Idle, Walk, Jog, Sitting Idle, Sitting Talking, Idle Talking, Dance, Interact, Jump Start) from [Universal Animation Library (Standard)](https://quaternius.itch.io/universal-animation-library) by [Quaternius](https://quaternius.com), mesh removed. Same skeleton as the bodies, so no retargeting. | CC0 1.0 |
| `public/assets/kloofendal_48d_partly_cloudy_puresky_2k.hdr` | [Kloofendal 48d Partly Cloudy (Pure Sky)](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) by Greg Zaal, Poly Haven. Fallback environment light only, used if the built-in room environment cannot be generated. | CC0 1.0 |

## Made for this project

- Sign boards in `public/assets/signs/` (six food-court stalls, the two park kiosks and the farm gate sign with seven crop icons), the awning palette, stall menus, the Torus Link train livery and the compact toast style come from an original design pack made for this project with Manus.

| File | Source | License |
|---|---|---|
| `public/assets/models/ev_solar_cart/` | Two-seat electric cart with a solar canopy, modelled from scratch in Blender for Vibe Tribe (one parks in every villa garage). | Original work, same license as the project |

## Poly Haven models

The 65 model folders and the 183 texture files listed below are Poly Haven assets, identified in the project handoff and matched to the official asset API. Poly Haven publishes its models, textures and HDRIs under **CC0 1.0 Universal**, including commercial use and redistribution. See the [Poly Haven asset license](https://polyhaven.com/license) and the full [CC0 legal text](LICENSES/CC0-1.0.txt). Attribution is voluntary under CC0; these credits preserve provenance.

Each model entry covers its `.gltf`, `.bin` and companion textures in that folder. Model geometry was simplified and meshopt-compressed with gltf-transform (MIT; a build-time tool, not shipped); three.js decodes it in the browser. The asset fetch scripts convert source JPG/PNG textures to WebP and update glTF image references. The 1K/2K texture scripts check downloaded source-file MD5 values before conversion. The current scripts are not a complete download log: `modular_street_seating` and some older texture selections are not in their current lists. Official metadata matching establishes the source asset names; this review did not compare every converted pixel or model buffer with upstream. Source and author metadata is recorded in [LICENSES/polyhaven-sources.json](LICENSES/polyhaven-sources.json).

| Folder under `public/assets/models/` | Author(s) | Source (CC0) |
| --- | --- | --- |
| `antique_ceramic_vase_01/` | James Ray Cock | [Antique Ceramic Vase 01](https://polyhaven.com/a/antique_ceramic_vase_01) |
| `ArmChair_01/` | Kirill Sannikov | [Arm Chair 01](https://polyhaven.com/a/ArmChair_01) |
| `binder_notebook/` | DaDrood | [Binder Notebook](https://polyhaven.com/a/binder_notebook) |
| `book_encyclopedia_set_01/` | John Malcolm | [Book Encyclopedia Set 01](https://polyhaven.com/a/book_encyclopedia_set_01) |
| `boulder_01/` | Rico Cilliers | [Boulder 01](https://polyhaven.com/a/boulder_01) |
| `brass_diya_lantern/` | Bhargav Kubal | [Brass Diya Lantern](https://polyhaven.com/a/brass_diya_lantern) |
| `calathea_orbifolia_01/` | Rob Tuytel, Rico Cilliers | [Calathea Orbifolia 01](https://polyhaven.com/a/calathea_orbifolia_01) |
| `celandine_01/` | Rob Tuytel, Rico Cilliers | [Celandine 01](https://polyhaven.com/a/celandine_01) |
| `ceramic_vase_02/` | James Ray Cock | [Ceramic Vase 02](https://polyhaven.com/a/ceramic_vase_02) |
| `dandelion_01/` | Rob Tuytel, Rico Cilliers | [Dandelion 01](https://polyhaven.com/a/dandelion_01) |
| `dining_table/` | Aron Łyczek | [Dining Table](https://polyhaven.com/a/dining_table) |
| `fern_02/` | Rob Tuytel, Rico Cilliers | [Fern 02](https://polyhaven.com/a/fern_02) |
| `filmstrip_projector_8mm/` | PeterM | [Filmstrip Projector 8mm](https://polyhaven.com/a/filmstrip_projector_8mm) |
| `flood_lights/` | James Ray Cock | [Flood Lights](https://polyhaven.com/a/flood_lights) |
| `flower_gazania/` | James Ray Cock, Jenelle van Heerden | [Flower Gazania](https://polyhaven.com/a/flower_gazania) |
| `football/` | Amal Kumar | [Football](https://polyhaven.com/a/football) |
| `gallinera_chair/` | Ulan Cabanilla | [Gallinera Chair](https://polyhaven.com/a/gallinera_chair) |
| `gallinera_table/` | Ulan Cabanilla | [Gallinera Table](https://polyhaven.com/a/gallinera_table) |
| `gaming_console/` | Sean Buckley | [Gaming Console](https://polyhaven.com/a/gaming_console) |
| `grass_medium_01/` | Rob Tuytel, Rico Cilliers | [Grass Medium 01](https://polyhaven.com/a/grass_medium_01) |
| `hanging_industrial_lamp/` | Kuutti Siitonen | [Hanging Industrial Lamp](https://polyhaven.com/a/hanging_industrial_lamp) |
| `horse_statue_01/` | Rico Cilliers | [Horse Statue 01](https://polyhaven.com/a/horse_statue_01) |
| `industrial_pastic_container/` | Galo Benivegna | [Industrial Plastic Container](https://polyhaven.com/a/industrial_pastic_container) |
| `industrial_pipe_lamp/` | Mateusz Sadek | [Industrial Pipe Lamp](https://polyhaven.com/a/industrial_pipe_lamp) |
| `industrial_storage_cart/` | Jule Bielitz | [Industrial Storage Cart](https://polyhaven.com/a/industrial_storage_cart) |
| `korean_public_payphone_01/` | UM JOORIN | [Korean Public Payphone 01](https://polyhaven.com/a/korean_public_payphone_01) |
| `lightbulb_led/` | Josh Dean | [Lightbulb Led](https://polyhaven.com/a/lightbulb_led) |
| `marble_bust_01/` | Rico Cilliers | [Marble Bust 01](https://polyhaven.com/a/marble_bust_01) |
| `Megaphone_01/` | Ethan Simon-Law | [Megaphone 01](https://polyhaven.com/a/Megaphone_01) |
| `metal_stool_01/` | Ulan Cabanilla | [Metal Stool 01](https://polyhaven.com/a/metal_stool_01) |
| `metal_stool_02/` | Ulan Cabanilla | [Metal Stool 02](https://polyhaven.com/a/metal_stool_02) |
| `modular_street_seating/` | Stuart Attenborrow | [Modular Street Seating](https://polyhaven.com/a/modular_street_seating) |
| `nettle_plant/` | Rob Tuytel, Rico Cilliers | [Nettle Plant](https://polyhaven.com/a/nettle_plant) |
| `old_military_crate/` | Jack Mava | [Old Military Crate](https://polyhaven.com/a/old_military_crate) |
| `pachira_aquatica_01/` | Rob Tuytel, Rico Cilliers | [Pachira Aquatica 01](https://polyhaven.com/a/pachira_aquatica_01) |
| `painted_wooden_bench/` | Kirill Sannikov | [Painted Wooden Bench](https://polyhaven.com/a/painted_wooden_bench) |
| `painted_wooden_cabinet/` | Kirill Sannikov | [Painted Wooden Cabinet](https://polyhaven.com/a/painted_wooden_cabinet) |
| `periwinkle_plant/` | Amal Kumar | [Periwinkle Plant](https://polyhaven.com/a/periwinkle_plant) |
| `planter_box_03/` | James Ray Cock | [Planter Box 03](https://polyhaven.com/a/planter_box_03) |
| `plastic_bottle_gallon/` | Rahul Chaudhary | [Plastic Bottle Gallon](https://polyhaven.com/a/plastic_bottle_gallon) |
| `plastic_crate_02/` | Fabi_G | [Plastic Crate 02](https://polyhaven.com/a/plastic_crate_02) |
| `portable_searchlight/` | Elijah Cragg | [Portable Searchlight](https://polyhaven.com/a/portable_searchlight) |
| `potted_plant_01/` | Rico Cilliers | [Potted Plant 01](https://polyhaven.com/a/potted_plant_01) |
| `potted_plant_02/` | Rico Cilliers | [Potted Plant 02](https://polyhaven.com/a/potted_plant_02) |
| `rock_moss_set_01/` | Kless Gyzen | [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01) |
| `round_wooden_table_02/` | Ulan Cabanilla | [Round Wooden Table 02](https://polyhaven.com/a/round_wooden_table_02) |
| `security_camera_02/` | Garrison Gager, Yann Kervran | [Security Camera 02](https://polyhaven.com/a/security_camera_02) |
| `shrub_01/` | Rico Cilliers | [Shrub 01](https://polyhaven.com/a/shrub_01) |
| `shrub_02/` | Rico Cilliers | [Shrub 02](https://polyhaven.com/a/shrub_02) |
| `shrub_04/` | Rico Cilliers | [Shrub 04](https://polyhaven.com/a/shrub_04) |
| `side_table_tall_01/` | James Ray Cock | [Side Table Tall 01](https://polyhaven.com/a/side_table_tall_01) |
| `Sofa_01/` | Kirill Sannikov | [Sofa 01](https://polyhaven.com/a/Sofa_01) |
| `spray_paint_bottles/` | James Ray Cock | [Spray Paint Bottles](https://polyhaven.com/a/spray_paint_bottles) |
| `street_lamp_01/` | Josh Dean | [Street Lamp 01](https://polyhaven.com/a/street_lamp_01) |
| `television_02/` | Benny Weimer | [Television 02](https://polyhaven.com/a/television_02) |
| `tree_stump_01/` | Rob Tuytel | [Tree Stump 01](https://polyhaven.com/a/tree_stump_01) |
| `vintage_day_bed/` | Aron Łyczek | [Vintage Day Bed](https://polyhaven.com/a/vintage_day_bed) |
| `vintage_grandfather_clock_01/` | Yann Kervran, James Ray Cock | [Vintage Grandfather Clock 01](https://polyhaven.com/a/vintage_grandfather_clock_01) |
| `vintage_radio_transceiver/` | Mateusz Sadek | [Vintage Radio Transceiver](https://polyhaven.com/a/vintage_radio_transceiver) |
| `vintage_spacecraft_instrument/` | Michał Wiśniewski | [Vintage Spacecraft Instrument](https://polyhaven.com/a/vintage_spacecraft_instrument) |
| `vintage_video_camera/` | James Ray Cock, Jenelle van Heerden | [Vintage Video Camera](https://polyhaven.com/a/vintage_video_camera) |
| `watering_can_metal_01/` | Charles Nderitu | [Watering Can Metal 01](https://polyhaven.com/a/watering_can_metal_01) |
| `wooden_barrels_01/` | James Ray Cock | [Wooden Barrels 01](https://polyhaven.com/a/wooden_barrels_01) |
| `wooden_crate_01/` | James Ray Cock | [Wooden Crate 01](https://polyhaven.com/a/wooden_crate_01) |
| `wooden_lantern_01/` | James Ray Cock | [Wooden Lantern 01](https://polyhaven.com/a/wooden_lantern_01) |

## Poly Haven textures

Every file is listed, including unused files that still ship. `diff` is diffuse/base color, `nor` is the OpenGL normal map and `arm` packs ambient occlusion, roughness and metalness. All rows are CC0; each source page covers the listed map variant.

### `public/assets/tex/` (1K)

| File | Poly Haven source (CC0) |
| --- | --- |
| `anti_skid_tiles_arm.webp` | [anti_skid_tiles](https://polyhaven.com/a/anti_skid_tiles) |
| `anti_skid_tiles_diff.webp` | [anti_skid_tiles](https://polyhaven.com/a/anti_skid_tiles) |
| `anti_skid_tiles_nor.webp` | [anti_skid_tiles](https://polyhaven.com/a/anti_skid_tiles) |
| `blue_metal_plate_arm.webp` | [blue_metal_plate](https://polyhaven.com/a/blue_metal_plate) |
| `blue_metal_plate_diff.webp` | [blue_metal_plate](https://polyhaven.com/a/blue_metal_plate) |
| `blue_metal_plate_nor.webp` | [blue_metal_plate](https://polyhaven.com/a/blue_metal_plate) |
| `coast_sand_01_arm.webp` | [coast_sand_01](https://polyhaven.com/a/coast_sand_01) |
| `coast_sand_01_diff.webp` | [coast_sand_01](https://polyhaven.com/a/coast_sand_01) |
| `coast_sand_01_nor.webp` | [coast_sand_01](https://polyhaven.com/a/coast_sand_01) |
| `dashed_anti_skid_tiles_arm.webp` | [dashed_anti_skid_tiles](https://polyhaven.com/a/dashed_anti_skid_tiles) |
| `dashed_anti_skid_tiles_diff.webp` | [dashed_anti_skid_tiles](https://polyhaven.com/a/dashed_anti_skid_tiles) |
| `dashed_anti_skid_tiles_nor.webp` | [dashed_anti_skid_tiles](https://polyhaven.com/a/dashed_anti_skid_tiles) |
| `farm_furrows_arm.webp` | [farm_furrows](https://polyhaven.com/a/farm_furrows) |
| `farm_furrows_diff.webp` | [farm_furrows](https://polyhaven.com/a/farm_furrows) |
| `farm_furrows_nor.webp` | [farm_furrows](https://polyhaven.com/a/farm_furrows) |
| `farm_soil_arm.webp` | [farm_soil](https://polyhaven.com/a/farm_soil) |
| `farm_soil_diff.webp` | [farm_soil](https://polyhaven.com/a/farm_soil) |
| `farm_soil_nor.webp` | [farm_soil](https://polyhaven.com/a/farm_soil) |
| `flower_scattered_dirt_arm.webp` | [flower_scattered_dirt](https://polyhaven.com/a/flower_scattered_dirt) |
| `flower_scattered_dirt_diff.webp` | [flower_scattered_dirt](https://polyhaven.com/a/flower_scattered_dirt) |
| `flower_scattered_dirt_nor.webp` | [flower_scattered_dirt](https://polyhaven.com/a/flower_scattered_dirt) |
| `forest_floor_arm.webp` | [forest_floor](https://polyhaven.com/a/forest_floor) |
| `forest_floor_diff.webp` | [forest_floor](https://polyhaven.com/a/forest_floor) |
| `forest_floor_nor.webp` | [forest_floor](https://polyhaven.com/a/forest_floor) |
| `forest_leaves_02_arm.webp` | [forest_leaves_02](https://polyhaven.com/a/forest_leaves_02) |
| `forest_leaves_02_diff.webp` | [forest_leaves_02](https://polyhaven.com/a/forest_leaves_02) |
| `forest_leaves_02_nor.webp` | [forest_leaves_02](https://polyhaven.com/a/forest_leaves_02) |
| `forrest_ground_01_arm.webp` | [forrest_ground_01](https://polyhaven.com/a/forrest_ground_01) |
| `forrest_ground_01_diff.webp` | [forrest_ground_01](https://polyhaven.com/a/forrest_ground_01) |
| `forrest_ground_01_nor.webp` | [forrest_ground_01](https://polyhaven.com/a/forrest_ground_01) |
| `hangar_concrete_floor_arm.webp` | [hangar_concrete_floor](https://polyhaven.com/a/hangar_concrete_floor) |
| `hangar_concrete_floor_diff.webp` | [hangar_concrete_floor](https://polyhaven.com/a/hangar_concrete_floor) |
| `hangar_concrete_floor_nor.webp` | [hangar_concrete_floor](https://polyhaven.com/a/hangar_concrete_floor) |
| `herringbone_parquet_arm.webp` | [herringbone_parquet](https://polyhaven.com/a/herringbone_parquet) |
| `herringbone_parquet_diff.webp` | [herringbone_parquet](https://polyhaven.com/a/herringbone_parquet) |
| `herringbone_parquet_nor.webp` | [herringbone_parquet](https://polyhaven.com/a/herringbone_parquet) |
| `hexagonal_concrete_paving_arm.webp` | [hexagonal_concrete_paving](https://polyhaven.com/a/hexagonal_concrete_paving) |
| `hexagonal_concrete_paving_diff.webp` | [hexagonal_concrete_paving](https://polyhaven.com/a/hexagonal_concrete_paving) |
| `hexagonal_concrete_paving_nor.webp` | [hexagonal_concrete_paving](https://polyhaven.com/a/hexagonal_concrete_paving) |
| `laminate_floor_arm.webp` | [laminate_floor](https://polyhaven.com/a/laminate_floor) |
| `laminate_floor_diff.webp` | [laminate_floor](https://polyhaven.com/a/laminate_floor) |
| `laminate_floor_nor.webp` | [laminate_floor](https://polyhaven.com/a/laminate_floor) |
| `large_grey_tiles_arm.webp` | [large_grey_tiles](https://polyhaven.com/a/large_grey_tiles) |
| `large_grey_tiles_diff.webp` | [large_grey_tiles](https://polyhaven.com/a/large_grey_tiles) |
| `large_grey_tiles_nor.webp` | [large_grey_tiles](https://polyhaven.com/a/large_grey_tiles) |
| `leafy_grass_arm.webp` | [leafy_grass](https://polyhaven.com/a/leafy_grass) |
| `leafy_grass_diff.webp` | [leafy_grass](https://polyhaven.com/a/leafy_grass) |
| `leafy_grass_nor.webp` | [leafy_grass](https://polyhaven.com/a/leafy_grass) |
| `long_white_tiles_arm.webp` | [long_white_tiles](https://polyhaven.com/a/long_white_tiles) |
| `long_white_tiles_diff.webp` | [long_white_tiles](https://polyhaven.com/a/long_white_tiles) |
| `long_white_tiles_nor.webp` | [long_white_tiles](https://polyhaven.com/a/long_white_tiles) |
| `metal_grate_rusty_arm.webp` | [metal_grate_rusty](https://polyhaven.com/a/metal_grate_rusty) |
| `metal_grate_rusty_diff.webp` | [metal_grate_rusty](https://polyhaven.com/a/metal_grate_rusty) |
| `metal_grate_rusty_nor.webp` | [metal_grate_rusty](https://polyhaven.com/a/metal_grate_rusty) |
| `metal_plate_02_arm.webp` | [metal_plate_02](https://polyhaven.com/a/metal_plate_02) |
| `metal_plate_02_diff.webp` | [metal_plate_02](https://polyhaven.com/a/metal_plate_02) |
| `metal_plate_02_nor.webp` | [metal_plate_02](https://polyhaven.com/a/metal_plate_02) |
| `metal_plate_arm.webp` | [metal_plate](https://polyhaven.com/a/metal_plate) |
| `metal_plate_diff.webp` | [metal_plate](https://polyhaven.com/a/metal_plate) |
| `metal_plate_nor.webp` | [metal_plate](https://polyhaven.com/a/metal_plate) |
| `mud_forest_arm.webp` | [mud_forest](https://polyhaven.com/a/mud_forest) |
| `mud_forest_diff.webp` | [mud_forest](https://polyhaven.com/a/mud_forest) |
| `mud_forest_nor.webp` | [mud_forest](https://polyhaven.com/a/mud_forest) |
| `painted_metal_shutter_arm.webp` | [painted_metal_shutter](https://polyhaven.com/a/painted_metal_shutter) |
| `painted_metal_shutter_diff.webp` | [painted_metal_shutter](https://polyhaven.com/a/painted_metal_shutter) |
| `painted_metal_shutter_nor.webp` | [painted_metal_shutter](https://polyhaven.com/a/painted_metal_shutter) |
| `rock_boulder_dry_arm.webp` | [rock_boulder_dry](https://polyhaven.com/a/rock_boulder_dry) |
| `rock_boulder_dry_diff.webp` | [rock_boulder_dry](https://polyhaven.com/a/rock_boulder_dry) |
| `rock_boulder_dry_nor.webp` | [rock_boulder_dry](https://polyhaven.com/a/rock_boulder_dry) |
| `roof_slates_02_arm.webp` | [roof_slates_02](https://polyhaven.com/a/roof_slates_02) |
| `roof_slates_02_diff.webp` | [roof_slates_02](https://polyhaven.com/a/roof_slates_02) |
| `roof_slates_02_nor.webp` | [roof_slates_02](https://polyhaven.com/a/roof_slates_02) |
| `rubber_tiles_arm.webp` | [rubber_tiles](https://polyhaven.com/a/rubber_tiles) |
| `rubber_tiles_diff.webp` | [rubber_tiles](https://polyhaven.com/a/rubber_tiles) |
| `rubber_tiles_nor.webp` | [rubber_tiles](https://polyhaven.com/a/rubber_tiles) |
| `smooth_concrete_floor_arm.webp` | [smooth_concrete_floor](https://polyhaven.com/a/smooth_concrete_floor) |
| `smooth_concrete_floor_diff.webp` | [smooth_concrete_floor](https://polyhaven.com/a/smooth_concrete_floor) |
| `smooth_concrete_floor_nor.webp` | [smooth_concrete_floor](https://polyhaven.com/a/smooth_concrete_floor) |
| `sparse_grass_arm.webp` | [sparse_grass](https://polyhaven.com/a/sparse_grass) |
| `sparse_grass_diff.webp` | [sparse_grass](https://polyhaven.com/a/sparse_grass) |
| `sparse_grass_nor.webp` | [sparse_grass](https://polyhaven.com/a/sparse_grass) |
| `white_oak_veneer_arm.webp` | [white_oak_veneer](https://polyhaven.com/a/white_oak_veneer) |
| `white_oak_veneer_diff.webp` | [white_oak_veneer](https://polyhaven.com/a/white_oak_veneer) |
| `white_oak_veneer_nor.webp` | [white_oak_veneer](https://polyhaven.com/a/white_oak_veneer) |
| `wood_chip_path_arm.webp` | [wood_chip_path](https://polyhaven.com/a/wood_chip_path) |
| `wood_chip_path_diff.webp` | [wood_chip_path](https://polyhaven.com/a/wood_chip_path) |
| `wood_chip_path_nor.webp` | [wood_chip_path](https://polyhaven.com/a/wood_chip_path) |

### `public/assets/tex2k/` (2K)

| File | Poly Haven source (CC0) |
| --- | --- |
| `anti_skid_tiles_arm.webp` | [anti_skid_tiles](https://polyhaven.com/a/anti_skid_tiles) |
| `anti_skid_tiles_diff.webp` | [anti_skid_tiles](https://polyhaven.com/a/anti_skid_tiles) |
| `anti_skid_tiles_nor.webp` | [anti_skid_tiles](https://polyhaven.com/a/anti_skid_tiles) |
| `coast_sand_01_arm.webp` | [coast_sand_01](https://polyhaven.com/a/coast_sand_01) |
| `coast_sand_01_diff.webp` | [coast_sand_01](https://polyhaven.com/a/coast_sand_01) |
| `coast_sand_01_nor.webp` | [coast_sand_01](https://polyhaven.com/a/coast_sand_01) |
| `dashed_anti_skid_tiles_arm.webp` | [dashed_anti_skid_tiles](https://polyhaven.com/a/dashed_anti_skid_tiles) |
| `dashed_anti_skid_tiles_diff.webp` | [dashed_anti_skid_tiles](https://polyhaven.com/a/dashed_anti_skid_tiles) |
| `dashed_anti_skid_tiles_nor.webp` | [dashed_anti_skid_tiles](https://polyhaven.com/a/dashed_anti_skid_tiles) |
| `farm_furrows_arm.webp` | [farm_furrows](https://polyhaven.com/a/farm_furrows) |
| `farm_furrows_diff.webp` | [farm_furrows](https://polyhaven.com/a/farm_furrows) |
| `farm_furrows_nor.webp` | [farm_furrows](https://polyhaven.com/a/farm_furrows) |
| `farm_soil_arm.webp` | [farm_soil](https://polyhaven.com/a/farm_soil) |
| `farm_soil_diff.webp` | [farm_soil](https://polyhaven.com/a/farm_soil) |
| `farm_soil_nor.webp` | [farm_soil](https://polyhaven.com/a/farm_soil) |
| `flower_scattered_dirt_arm.webp` | [flower_scattered_dirt](https://polyhaven.com/a/flower_scattered_dirt) |
| `flower_scattered_dirt_diff.webp` | [flower_scattered_dirt](https://polyhaven.com/a/flower_scattered_dirt) |
| `flower_scattered_dirt_nor.webp` | [flower_scattered_dirt](https://polyhaven.com/a/flower_scattered_dirt) |
| `forest_floor_arm.webp` | [forest_floor](https://polyhaven.com/a/forest_floor) |
| `forest_floor_diff.webp` | [forest_floor](https://polyhaven.com/a/forest_floor) |
| `forest_floor_nor.webp` | [forest_floor](https://polyhaven.com/a/forest_floor) |
| `forest_leaves_02_arm.webp` | [forest_leaves_02](https://polyhaven.com/a/forest_leaves_02) |
| `forest_leaves_02_diff.webp` | [forest_leaves_02](https://polyhaven.com/a/forest_leaves_02) |
| `forest_leaves_02_nor.webp` | [forest_leaves_02](https://polyhaven.com/a/forest_leaves_02) |
| `forrest_ground_01_arm.webp` | [forrest_ground_01](https://polyhaven.com/a/forrest_ground_01) |
| `forrest_ground_01_diff.webp` | [forrest_ground_01](https://polyhaven.com/a/forrest_ground_01) |
| `forrest_ground_01_nor.webp` | [forrest_ground_01](https://polyhaven.com/a/forrest_ground_01) |
| `hangar_concrete_floor_arm.webp` | [hangar_concrete_floor](https://polyhaven.com/a/hangar_concrete_floor) |
| `hangar_concrete_floor_diff.webp` | [hangar_concrete_floor](https://polyhaven.com/a/hangar_concrete_floor) |
| `hangar_concrete_floor_nor.webp` | [hangar_concrete_floor](https://polyhaven.com/a/hangar_concrete_floor) |
| `herringbone_parquet_arm.webp` | [herringbone_parquet](https://polyhaven.com/a/herringbone_parquet) |
| `herringbone_parquet_diff.webp` | [herringbone_parquet](https://polyhaven.com/a/herringbone_parquet) |
| `herringbone_parquet_nor.webp` | [herringbone_parquet](https://polyhaven.com/a/herringbone_parquet) |
| `hexagonal_concrete_paving_arm.webp` | [hexagonal_concrete_paving](https://polyhaven.com/a/hexagonal_concrete_paving) |
| `hexagonal_concrete_paving_diff.webp` | [hexagonal_concrete_paving](https://polyhaven.com/a/hexagonal_concrete_paving) |
| `hexagonal_concrete_paving_nor.webp` | [hexagonal_concrete_paving](https://polyhaven.com/a/hexagonal_concrete_paving) |
| `laminate_floor_arm.webp` | [laminate_floor](https://polyhaven.com/a/laminate_floor) |
| `laminate_floor_diff.webp` | [laminate_floor](https://polyhaven.com/a/laminate_floor) |
| `laminate_floor_nor.webp` | [laminate_floor](https://polyhaven.com/a/laminate_floor) |
| `large_grey_tiles_arm.webp` | [large_grey_tiles](https://polyhaven.com/a/large_grey_tiles) |
| `large_grey_tiles_diff.webp` | [large_grey_tiles](https://polyhaven.com/a/large_grey_tiles) |
| `large_grey_tiles_nor.webp` | [large_grey_tiles](https://polyhaven.com/a/large_grey_tiles) |
| `leafy_grass_arm.webp` | [leafy_grass](https://polyhaven.com/a/leafy_grass) |
| `leafy_grass_diff.webp` | [leafy_grass](https://polyhaven.com/a/leafy_grass) |
| `leafy_grass_nor.webp` | [leafy_grass](https://polyhaven.com/a/leafy_grass) |
| `long_white_tiles_arm.webp` | [long_white_tiles](https://polyhaven.com/a/long_white_tiles) |
| `long_white_tiles_diff.webp` | [long_white_tiles](https://polyhaven.com/a/long_white_tiles) |
| `long_white_tiles_nor.webp` | [long_white_tiles](https://polyhaven.com/a/long_white_tiles) |
| `mud_forest_arm.webp` | [mud_forest](https://polyhaven.com/a/mud_forest) |
| `mud_forest_diff.webp` | [mud_forest](https://polyhaven.com/a/mud_forest) |
| `mud_forest_nor.webp` | [mud_forest](https://polyhaven.com/a/mud_forest) |
| `rubber_tiles_arm.webp` | [rubber_tiles](https://polyhaven.com/a/rubber_tiles) |
| `rubber_tiles_diff.webp` | [rubber_tiles](https://polyhaven.com/a/rubber_tiles) |
| `rubber_tiles_nor.webp` | [rubber_tiles](https://polyhaven.com/a/rubber_tiles) |
| `smooth_concrete_floor_arm.webp` | [smooth_concrete_floor](https://polyhaven.com/a/smooth_concrete_floor) |
| `smooth_concrete_floor_diff.webp` | [smooth_concrete_floor](https://polyhaven.com/a/smooth_concrete_floor) |
| `smooth_concrete_floor_nor.webp` | [smooth_concrete_floor](https://polyhaven.com/a/smooth_concrete_floor) |
| `sparse_grass_arm.webp` | [sparse_grass](https://polyhaven.com/a/sparse_grass) |
| `sparse_grass_diff.webp` | [sparse_grass](https://polyhaven.com/a/sparse_grass) |
| `sparse_grass_nor.webp` | [sparse_grass](https://polyhaven.com/a/sparse_grass) |
| `white_oak_veneer_arm.webp` | [white_oak_veneer](https://polyhaven.com/a/white_oak_veneer) |
| `white_oak_veneer_diff.webp` | [white_oak_veneer](https://polyhaven.com/a/white_oak_veneer) |
| `white_oak_veneer_nor.webp` | [white_oak_veneer](https://polyhaven.com/a/white_oak_veneer) |
| `wood_chip_path_arm.webp` | [wood_chip_path](https://polyhaven.com/a/wood_chip_path) |
| `wood_chip_path_diff.webp` | [wood_chip_path](https://polyhaven.com/a/wood_chip_path) |
| `wood_chip_path_nor.webp` | [wood_chip_path](https://polyhaven.com/a/wood_chip_path) |

### `public/assets/tex4k/` (4K, Ultra quality tier)

4K ground textures for the Ultra quality tier. The ground set in `tex`, `tex2k` and `tex4k` was fetched by [tools/fetch_eco.py](tools/fetch_eco.py), which checks each source file's MD5 before conversion.

| File | Poly Haven source (CC0) |
| --- | --- |
| `coast_sand_01_arm.webp` | [coast_sand_01](https://polyhaven.com/a/coast_sand_01) |
| `coast_sand_01_diff.webp` | [coast_sand_01](https://polyhaven.com/a/coast_sand_01) |
| `coast_sand_01_nor.webp` | [coast_sand_01](https://polyhaven.com/a/coast_sand_01) |
| `farm_furrows_arm.webp` | [farm_furrows](https://polyhaven.com/a/farm_furrows) |
| `farm_furrows_diff.webp` | [farm_furrows](https://polyhaven.com/a/farm_furrows) |
| `farm_furrows_nor.webp` | [farm_furrows](https://polyhaven.com/a/farm_furrows) |
| `farm_soil_arm.webp` | [farm_soil](https://polyhaven.com/a/farm_soil) |
| `farm_soil_diff.webp` | [farm_soil](https://polyhaven.com/a/farm_soil) |
| `farm_soil_nor.webp` | [farm_soil](https://polyhaven.com/a/farm_soil) |
| `flower_scattered_dirt_arm.webp` | [flower_scattered_dirt](https://polyhaven.com/a/flower_scattered_dirt) |
| `flower_scattered_dirt_diff.webp` | [flower_scattered_dirt](https://polyhaven.com/a/flower_scattered_dirt) |
| `flower_scattered_dirt_nor.webp` | [flower_scattered_dirt](https://polyhaven.com/a/flower_scattered_dirt) |
| `forest_floor_arm.webp` | [forest_floor](https://polyhaven.com/a/forest_floor) |
| `forest_floor_diff.webp` | [forest_floor](https://polyhaven.com/a/forest_floor) |
| `forest_floor_nor.webp` | [forest_floor](https://polyhaven.com/a/forest_floor) |
| `forest_leaves_02_arm.webp` | [forest_leaves_02](https://polyhaven.com/a/forest_leaves_02) |
| `forest_leaves_02_diff.webp` | [forest_leaves_02](https://polyhaven.com/a/forest_leaves_02) |
| `forest_leaves_02_nor.webp` | [forest_leaves_02](https://polyhaven.com/a/forest_leaves_02) |
| `leafy_grass_arm.webp` | [leafy_grass](https://polyhaven.com/a/leafy_grass) |
| `leafy_grass_diff.webp` | [leafy_grass](https://polyhaven.com/a/leafy_grass) |
| `leafy_grass_nor.webp` | [leafy_grass](https://polyhaven.com/a/leafy_grass) |
| `mud_forest_arm.webp` | [mud_forest](https://polyhaven.com/a/mud_forest) |
| `mud_forest_diff.webp` | [mud_forest](https://polyhaven.com/a/mud_forest) |
| `mud_forest_nor.webp` | [mud_forest](https://polyhaven.com/a/mud_forest) |
| `sparse_grass_arm.webp` | [sparse_grass](https://polyhaven.com/a/sparse_grass) |
| `sparse_grass_diff.webp` | [sparse_grass](https://polyhaven.com/a/sparse_grass) |
| `sparse_grass_nor.webp` | [sparse_grass](https://polyhaven.com/a/sparse_grass) |
| `wood_chip_path_arm.webp` | [wood_chip_path](https://polyhaven.com/a/wood_chip_path) |
| `wood_chip_path_diff.webp` | [wood_chip_path](https://polyhaven.com/a/wood_chip_path) |
| `wood_chip_path_nor.webp` | [wood_chip_path](https://polyhaven.com/a/wood_chip_path) |

Fetch tools: [fetch_station.py](tools/fetch_station.py), [fetch_castle.py](tools/fetch_castle.py), [fetch_2k.py](tools/fetch_2k.py), and [fetch_eco.py](tools/fetch_eco.py) (ecosystem ground textures at 1K, 2K and 4K, plus plant, rock and prop models at 1K; MD5-checked). Assets named by an old script but absent from the shipped folders are not represented as shipped assets here.

## Browser runtime libraries

`public/index.html` loads these packages through jsDelivr. The versioned package license files were downloaded unchanged for the handover; they apply to the libraries, not automatically to separately sourced models.

| Package | Version used | License | Source | Full shipped notice |
| --- | --- | --- | --- | --- |
| three.js, including WebGPU, TSL and imported `examples/jsm` helpers | `0.187.0` (r187) | MIT | [three.js](https://github.com/mrdoob/three.js), [versioned package](https://cdn.jsdelivr.net/npm/three@0.187.0/package.json) | [three.js MIT](LICENSES/three@0.187.0-MIT.txt) |
| `@dgreenheck/ez-tree` | `1.1.0` | MIT | [Daniel Greenheck / ez-tree](https://github.com/dgreenheck/ez-tree), [versioned package](https://cdn.jsdelivr.net/npm/@dgreenheck/ez-tree@1.1.0/package.json) | [ez-tree MIT](LICENSES/ez-tree@1.1.0-MIT.txt) |

## Fonts

The webfont is **Inter Variable**, by the Inter Project Authors, loaded from `@fontsource-variable/inter@5/index.css` through jsDelivr. That floating major-version URL resolved to package **5.3.0** on 5 December 2026; it is not pinned to that exact version in the app. The font is **SIL Open Font License 1.1 (OFL-1.1)**. Sources: [Inter](https://rsms.me/inter/), [versioned Fontsource package](https://cdn.jsdelivr.net/npm/@fontsource-variable/inter@5.3.0/package.json). The complete copyright notice and terms are in [LICENSES/Inter@5.3.0-OFL-1.1.txt](LICENSES/Inter@5.3.0-OFL-1.1.txt). Retain the font notice when bundling it; the OFL permits bundling with software but does not permit selling the font by itself.

`public/css/app.css` also names system fallbacks (`Inter`, `system-ui`, `-apple-system`, `Segoe UI`, `sans-serif`, `ui-monospace`, `SFMono-Regular`, `Consolas`, `monospace`). These names select fonts installed on the viewer's device; those font files are not bundled by this project. No second webfont import was found in the HTML/CSS.

## npm runtime dependencies

Versions below are the resolved, installed versions in `package-lock.json`; `package.json` allows the shown compatible updates. The package license files were copied byte-for-byte from `node_modules`.

| Package | Declared range | Installed version | License | Source | Full shipped notice |
| --- | --- | --- | --- | --- | --- |
| `@modelcontextprotocol/sdk` | `^1.32.2` | `1.32.2` | MIT | [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) | [MIT](LICENSES/npm/modelcontextprotocol__sdk@1.32.2/LICENSE) |
| `pdf-lib` | `^1.17.1` | `1.17.1` | MIT | [pdf-lib](https://github.com/Hopding/pdf-lib) | [MIT](LICENSES/npm/pdf-lib@1.17.1/LICENSE.md) |
| `ws` | `^8.23.1` | `8.23.1` | MIT | [ws](https://github.com/websockets/ws) | [MIT](LICENSES/npm/ws@8.23.1/LICENSE) |
| `zod` | `^4.6.7` | `4.6.7` | MIT | [Zod](https://github.com/colinhacks/zod) | [MIT](LICENSES/npm/zod@4.6.7/LICENSE) |

The dependency notice bundle also includes all **98 distinct installed package/version pairs** across **101 lockfile install paths**, not just the four direct dependencies. This includes the PDF font-metrics and PNG packages, Pako's MIT license and bundled zlib source notices, and tslib's separate copyright notice. See the [complete package/license index](LICENSES/README.md) and the [source, path and SHA-256 manifest](LICENSES/manifest.json). Rebuild this inventory if dependencies, CDN versions or assets change.

District pylons and interactive trade indicators are made in code for this project. This release adds no third-party assets. The earlier character files and unidentified HDR were removed; the shipped replacements are listed under Characters and environment light above.
