#pragma once

class CL_CollisionOutline;

class GameObject
{
// Construction
public:
	GameObject() {  }

// Attributes
public:
	
// Operations
public:
	virtual void updateSprites() {};
	virtual bool update(int timeElapsed_ms) { return false; }
	virtual bool hitCheck(CL_CollisionOutline *outline, GameObject *object) { return false; }
	
protected:
};

