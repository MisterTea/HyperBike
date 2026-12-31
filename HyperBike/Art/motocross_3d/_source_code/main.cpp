
//  NOOB STUFF:
//  IN CODE::BLOCKS: (Should compile and start from your Irrlicht "examples" folder), else...
//  EDIT, TO MATCH IN YOUR SYSTEM:
//  "Project" --> "Build options" --> "Linker settings"
//  "Project" --> "Build options" --> "Search directories" --> "Compiler" AND "Linker" TABs
//  ALSO TAKE A LOOK AT:
//  "Project" --> "Properties" TAB




#include <irrlicht.h>
// #include <iostream>
// #include "XEffects.h"

using namespace irr;
using namespace core;
using namespace scene;
using namespace video;
using namespace io;
using namespace gui;

#ifdef _MSC_VER
#pragma comment(lib, "Irrlicht.lib")
#endif


bool debug = false; // DEBUG MODE?









int main()
{




	/// Create device and exit if creation failed:
	IrrlichtDevice *device = createDevice(video::EDT_OPENGL, core::dimension2d<u32>(800, 600));
	if (device == 0){ return 1; }

	video::IVideoDriver* driver = device->getVideoDriver();     // Create Driver
	scene::ISceneManager* smgr = device->getSceneManager();     // Create Scene Manager
	gui::IGUIEnvironment* guienv = device->getGUIEnvironment(); // For GUI texts
    // Initialise the EffectHandler:
	// EffectHandler* effect = new EffectHandler(device, driver->getScreenSize(), true, true, true);





	/// Load all files from:
	device->getFileSystem()->addZipFileArchive("media/world.zip");

	/// Create FOG: (E_FOG_TYPE ---> EFT_FOG_EXP or EFT_FOG_LINEAR or EFT_FOG_EXP2)
    // SYNTAX: driver->setFog(SColor, E_FOG_TYPE, f32, f32, f32, bool, bool);
    driver->setFog(video::SColor(0,0.0,0.0,0.0), video::EFT_FOG_LINEAR, 250, 1000, .003f, true, false);
    // node->setMaterialFlag(video::EMF_FOG_ENABLE, true);

	/// Create SKY:
	ISceneNode* sky = smgr->addSkyDomeSceneNode(driver->getTexture("sky.jpg"),8,8,1.0f,2.0f);
    // Animate SKY:
	ISceneNodeAnimator* sky_animation = smgr->createRotationAnimator(vector3df(0, 0.04f, 0));
    sky->addAnimator(sky_animation);
    sky_animation->drop();

	/// Load BIKE:
	// scene::IAnimatedMesh* mesh = smgr->getMesh("motocross.x");
	IMeshSceneNode* nodeMoto = smgr->addMeshSceneNode(smgr->getMesh("motocross.obj")->getMesh(0));
	nodeMoto->setPosition(vector3df(0, 0, 0));
	nodeMoto->setScale(core::vector3df(1, 1, 1));
	nodeMoto->setRotation(core::vector3df(0, 90, 0));
	for(u32 i=0;i < nodeMoto->getMaterialCount(); ++i){ nodeMoto->getMaterial(i).Lighting = true; } // This node´s materials are affected by light?
	nodeMoto->setMaterialFlag(video::EMF_FOG_ENABLE, true); // This node is affected by fog?
	// effect->addShadowToNode(nodeMoto, EFT_NONE);

	/// Load TERRAIN:
	// scene::IAnimatedMesh* mesh = smgr->getMesh("motocross.x");
	IMeshSceneNode* nodeTerr = smgr->addMeshSceneNode(smgr->getMesh("road.obj")->getMesh(0));
	nodeTerr->setPosition(vector3df(0, -24, 0));
	nodeTerr->setScale(core::vector3df(0.5, 0.5, 0.5));
	nodeTerr->setRotation(core::vector3df(0, 90, 0));
	for(u32 i=0;i < nodeTerr->getMaterialCount(); ++i){ nodeTerr->getMaterial(i).Lighting = true; } // This node´s materials are affected by light?
	nodeTerr->setMaterialFlag(video::EMF_FOG_ENABLE, true); // This node is affected by fog?
	nodeTerr->setMaterialTexture(0, driver->getTexture("DirtTrack.png")); // Add a texture to this node.
	// effect->addShadowToNode(nodeTerr, EFT_NONE);

	/// Lights:
    // Add node light: (This one affects only nodeMoto)
    smgr->addLightSceneNode(0, core::vector3df(0,100,0), video::SColorf(0.4f,0.4f,0.4f),30);

    // Add ambient light:
    smgr->setAmbientLight(video::SColorf(0.6f,0.6f,0.6f));







	/// Create particle system: (BIKE ENGINE SMOKE) ################## START ##################

	scene::IParticleSystemSceneNode* ps55   = 0;  // Bike smoke
    scene::IParticleEmitter* em55           = 0;  // Bike smoke

	ps55 = smgr->addParticleSystemSceneNode(false);
    em55 = ps55->createBoxEmitter(
	core::aabbox3d<f32>(-15,0,-15,5,1,5),  // emitter size --> aabbox3d  (T minx, T miny, T minz, T maxx, T maxy, T maxz)
                                           // emitter size --> aabbox3d  (T minx, T miny, T minz, largura, altura, espessura)
	core::vector3df(-0.01f,0.0f,0.0f),     // initial direction. Y = speed
	30,100,                                // emit rate variation
	// video::SColor(0,0,0,255),           // darkest color
	video::SColor(0,10,10,10),             // darkest color
	video::SColor(0,40,40,40),             // brightest color
	100,800,10,                            // min age, max age, angle
	core::dimension2df(0.5f, 0.5f),        // min size
	core::dimension2df(2.5f, 2.5f));       // max size

	ps55->setEmitter(em55); // Grabs the emitter
	em55->drop();           // We can drop it here, without deleting it

	scene::IParticleAffector* paf55 = ps55->createFadeOutParticleAffector(video::SColor(0,0,0,0)); // Fade out particles
	ps55->addAffector(paf55); // Same goes for the affector
	paf55->drop();

	ps55->setPosition(core::vector3df( nodeMoto->getPosition().X-9, nodeMoto->getPosition().Y, nodeMoto->getPosition().Z-1 )); // x, y, z: profundidade
	// ps55->setScale(core::vector3df(100,100,100));
	ps55->setScale(core::vector3df(0.01, 0.01, 0.01));
	ps55->setMaterialFlag(video::EMF_ZWRITE_ENABLE, false);
	ps55->setMaterialTexture(0, driver->getTexture("smoke.bmp"));
	ps55->setMaterialType(video::EMT_TRANSPARENT_VERTEX_ALPHA);      // Transparent texture.
	// ps55->setMaterialType(video::EMT_TRANSPARENT_ALPHA_CHANNEL);  // Transparent texture.
	// ps55->setMaterialType(EMT_TRANSPARENT_REFLECTION_2_LAYER);    // Transparent texture.
	ps55->setMaterialFlag(video::EMF_LIGHTING, false);               // Node is affected by LIGHT?
	ps55->setMaterialFlag(video::EMF_NORMALIZE_NORMALS, true);
	if(debug){ ps55->setDebugDataVisible(scene::EDS_BBOX); };        // DEBUG ONLY!
	// effect->excludeNodeFromLightingCalculations(ps55);            // Settings for XEffects (Shadows & Other effects)

	/// Create particle system: (BIKE ENGINE SMOKE) ################## ENDS ##################




	/// Create particle system: (FLAMES) ################## START ##################

	scene::IParticleSystemSceneNode* ps3 = smgr->addParticleSystemSceneNode(false);

	scene::IParticleEmitter* em3 = ps3->createBoxEmitter(
	core::aabbox3d<f32>(-7,0,-7,7,1,7),   // emitter size --> aabbox3d  (T minx, T miny, T minz, T maxx, T maxy, T maxz)
                                          // emitter size --> aabbox3d  (T minx, T miny, T minz, largura, altura, espessura)
	core::vector3df(0.0f,0.09f,0.0f),     // initial direction. Y = speed
	5,40,                                 // emit rate
	// video::SColor(0,0,0,255),          // darkest color
	video::SColor(0,255,255,255),         // darkest color
	video::SColor(0,255,255,255),         // brightest color
	500,2000,5,                           // min age, max age, angle
	core::dimension2df(2.0f,2.0f),        // min size
	core::dimension2df(30.f,30.f));       // max size

	ps3->setEmitter(em3);   // Grabs the emitter
	em3->drop();            // We can drop it here, without deleting it

	scene::IParticleAffector* paf3 = ps3->createFadeOutParticleAffector(); // Fade out particles
	ps3->addAffector(paf3); // Same goes for the affector
	paf3->drop();

	ps3->setPosition(core::vector3df(170,0,0)); // x, y, z
	// ps3->setScale(core::vector3df(100,100,100));
	ps3->setScale(core::vector3df(1,1,1));
	ps3->setMaterialFlag(video::EMF_ZWRITE_ENABLE, false);
	ps3->setMaterialTexture(0, driver->getTexture("fire.bmp"));
	ps3->setMaterialType(video::EMT_TRANSPARENT_VERTEX_ALPHA);     // Transparent texture.
	// ps3->setMaterialType(video::EMT_TRANSPARENT_ALPHA_CHANNEL); // Transparent texture.
	// ps3->setMaterialType(EMT_TRANSPARENT_REFLECTION_2_LAYER);   // Transparent texture.
	ps3->setMaterialFlag(video::EMF_LIGHTING, false);              // Node is affected by LIGHT?
	ps3->setMaterialFlag(video::EMF_NORMALIZE_NORMALS, true);
	if(debug){ ps3->setDebugDataVisible(scene::EDS_BBOX); };       // DEBUG ONLY!
	// effect->excludeNodeFromLightingCalculations(ps3);

	/// Create particle system: (FLAMES) ################## ENDS ##################










	// smgr->addTextSceneNode(guienv->getBuiltInFont(), L"RONALDO", video::SColor(255,255,255,255), node7, core::vector3df(node7->getPosition().X,node7->getPosition().Y+2,node7->getPosition().Z)); // video::SColor(255,255,255,255)

	/// Create camera:
    scene::ICameraSceneNode* camera = smgr->addCameraSceneNodeFPS();
    camera->setPosition(core::vector3df(0,0,-100));
    camera->setTarget(core::vector3df(0,0,0));
    camera->setFarValue(3000.0f);

	/// Other settings:
	device->getCursorControl()->setVisible(false); // Hide mouse cursor


	/// Add GUI image:
	guienv->addImage(driver->getTexture("irrlicht.png"),position2d<int>(650,5));





    /// MAIN LOOP:

	int lastFPS = -1;

	while(device->run())
	{
		if (device->isWindowActive())
		{
			driver->beginScene(true, true, video::SColor(0,0,0,0));
			int fps = driver->getFPS();

			if (lastFPS != fps)
			{
				core::stringw str = L"MOTOCROSS ["; str += driver->getName(); str += "] FPS:"; str += fps;
				device->setWindowCaption(str.c_str());
				lastFPS = fps;
			}

			smgr->drawAll();
            // effect->update();  // Draw Shadows
			// flare->render();   // Draw flares
			guienv->drawAll();    // Draw GUI
			driver->endScene();

		}
		else
		{
        	device->yield();
		}

	}


	device->drop();
	return 0;
}
