extends SceneTree

# 4 m samples. Keep the original downtown perfectly flat.
const SIZE := 512
const STEP := 4
func _initialize():
	call_deferred("bake")

func bake():
	var camera := Camera3D.new()
	root.add_child(camera)
	camera.make_current()
	var terrain := Terrain3D.new()
	terrain.free_editor_textures = false
	terrain.region_size = 256
	terrain.vertex_spacing = STEP
	root.add_child(terrain)
	await process_frame
	var noise := FastNoiseLite.new()
	noise.seed = 3721
	noise.frequency = 0.005
	noise.fractal_octaves = 4
	var img := Image.create_empty(SIZE, SIZE, false, Image.FORMAT_RF)
	for j in SIZE:
		var z := (j - SIZE/2) * STEP
		for i in SIZE:
			var x := (i - SIZE/2) * STEP
			var inland := -x - 320
			var outer := maxf(inland, absf(z) - 330)
			var coast := 1.0 - smoothstep(75.0, 124.0, x)
			var n := noise.get_noise_2d(x,z)
			var hills := smoothstep(0, 335, outer) * (88 + 87*n + 22*cos(z*0.022))
			# Carve the switchback through the western foothills.
			var bend := 75.0 * sin(maxf(0, inland-55) * 0.012) * smoothstep(55, 210, inland)
			var path := smoothstep(8, 71, absf(z - bend))
			var grade := 0.047 * maxf(0,inland) + 2.3*sin(inland * 0.027)
			var h := lerpf(grade * smoothstep(0,60,inland),hills,path) * coast
			img.set_pixel(i, j, Color(maxf(0,h),0,0))
	var maps: Array[Image] = [img, null, null]
	terrain.data.import_images(maps, Vector3(-1024,0,-1024), 0.0, 1.0)
	await process_frame
	var regions = terrain.data.get_regions_active()
	if regions.size() != 4:
		push_error("Terrain3D did not build four regions")
		quit(1)
		return
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path("res://regions"))
	terrain.data.save_directory("res://regions")
	# Re-open the actual region resources before writing browser data.
	terrain.data.load_directory("res://regions")
	await process_frame
	var output := FileAccess.open("res://../../terrain/west.bin", FileAccess.WRITE)
	var peak := 0.0
	for j in SIZE:
		for i in SIZE:
			var h := terrain.data.get_height(Vector3((i-256)*STEP,0,(j-256)*STEP))
			if not is_finite(h) or h > 650 or h < -0.01:
				push_error("Invalid elevation at %d,%d" % [i,j])
				quit(1)
				return
			peak = maxf(h, peak)
			output.store_16(roundi(h * 100.0))
	output.close()
	print("Terrain3D regions ",regions.size()," max metres ",peak)
	quit(0 if peak > 50 else 1)

