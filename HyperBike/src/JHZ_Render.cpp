/*
* Copyright (c) 2006-2007 Erin Catto http://www.gphysics.com
*
* This software is provided 'as-is', without any express or implied
* warranty.  In no event will the authors be held liable for any damages
* arising from the use of this software.
* Permission is granted to anyone to use this software for any purpose,
* including commercial applications, and to alter it and redistribute it
* freely, subject to the following restrictions:
* 1. The origin of this software must not be misrepresented; you must not
* claim that you wrote the original software. If you use this software
* in a product, an acknowledgment in the product documentation would be
* appreciated but is not required.
* 2. Altered source versions must be plainly marked as such, and must not be
* misrepresented as being the original software.
* 3. This notice may not be removed or altered from any source distribution.
*/
#include "precomp.h"

#include "JHZ_Render.h"

#include <cstdio>
#include <cstdarg>
#include <cstring>
using namespace std;

void DebugDraw::DrawPolygon(const b2Vec2* vertices, int32 vertexCount, const b2Color& color)
{
    sf::Shape polygon;
    for(int a=0;a<vertexCount;a++)
    {
        polygon.AddPoint(
            vertices[a].x*PHYSICS_WORLD_RATIO,
            vertices[a].y*PHYSICS_WORLD_RATIO,
            sf::Color(color.r*255,color.g*255,color.b*255)
            );
    }
    polygon.EnableFill(false);
    polygon.EnableOutline(true);
    polygon.SetOutlineWidth(1);
    app->Draw(polygon);
}

void DebugDraw::DrawSolidPolygon(const b2Vec2* vertices, int32 vertexCount, const b2Color& color)
{
    sf::Shape polygon;
    for(int a=0;a<vertexCount;a++)
    {
        polygon.AddPoint(
            vertices[a].x*PHYSICS_WORLD_RATIO,
            vertices[a].y*PHYSICS_WORLD_RATIO,
            sf::Color(color.r*255,color.g*255,color.b*255,64),
            sf::Color(color.r*255,color.g*255,color.b*255)
            );
    }
    polygon.EnableFill(true);
    polygon.EnableOutline(true);
    polygon.SetOutlineWidth(1);
    app->Draw(polygon);
}

void DebugDraw::DrawCircle(const b2Vec2& center, float32 radius, const b2Color& color)
{
    sf::Shape circle = sf::Shape::Circle(
        center.x*PHYSICS_WORLD_RATIO,
        center.y*PHYSICS_WORLD_RATIO,
        radius*PHYSICS_WORLD_RATIO,
        sf::Color(color.r*255,color.g*255,color.b*255),
        1,
        sf::Color(color.r*255,color.g*255,color.b*255)
        );
    circle.EnableFill(false);
    circle.EnableOutline(true);
    app->Draw(circle);
}

void DebugDraw::DrawSolidCircle(const b2Vec2& center, float32 radius, const b2Vec2& axis, const b2Color& color)
{
    sf::Shape circle = sf::Shape::Circle(
        center.x*PHYSICS_WORLD_RATIO,
        center.y*PHYSICS_WORLD_RATIO,
        radius*PHYSICS_WORLD_RATIO,
        sf::Color(color.r*255,color.g*255,color.b*255,64),
        1,
        sf::Color(color.r*255,color.g*255,color.b*255)
        );
    circle.EnableFill(true);
    circle.EnableOutline(true);
    app->Draw(circle);
}

void DebugDraw::DrawSegment(const b2Vec2& p1, const b2Vec2& p2, const b2Color& color)
{
    sf::Shape line = sf::Shape::Line(
        p1.x*PHYSICS_WORLD_RATIO,
        p1.y*PHYSICS_WORLD_RATIO,
        p2.x*PHYSICS_WORLD_RATIO,
        p2.y*PHYSICS_WORLD_RATIO,
        1,
        sf::Color(color.r*255,color.g*255,color.b*255,255)
        );
    app->Draw(line);
}

void DebugDraw::DrawTransform(const b2Transform& xf)
{
    /*
	b2Vec2 p1 = xf.position, p2;
	const float32 k_axisScale = 0.4f;
	glBegin(GL_LINES);
	
	glColor3f(1.0f, 0.0f, 0.0f);
	glVertex2f(p1.x, p1.y);
	p2 = p1 + k_axisScale * xf.R.col1;
	glVertex2f(p2.x, p2.y);

	glColor3f(0.0f, 1.0f, 0.0f);
	glVertex2f(p1.x, p1.y);
	p2 = p1 + k_axisScale * xf.R.col2;
	glVertex2f(p2.x, p2.y);

	glEnd();
    */
}

void DebugDraw::DrawPoint(const b2Vec2& p, float32 size, const b2Color& color)
{
    /*
	glPointSize(size);
	glBegin(GL_POINTS);
	glColor3f(color.r, color.g, color.b);
	glVertex2f(p.x, p.y);
	glEnd();
	glPointSize(1.0f);
    */
}

void DebugDraw::DrawString(int x, int y, const char *string, ...)
{
    /*
	char buffer[128];

	va_list arg;
	va_start(arg, string);
	vsprintf(buffer, string, arg);
	va_end(arg);

	glMatrixMode(GL_PROJECTION);
	glPushMatrix();
	glLoadIdentity();
	int w = glutGet(GLUT_WINDOW_WIDTH);
	int h = glutGet(GLUT_WINDOW_HEIGHT);
	gluOrtho2D(0, w, h, 0);
	glMatrixMode(GL_MODELVIEW);
	glPushMatrix();
	glLoadIdentity();

	glColor3f(0.9f, 0.6f, 0.6f);
	glRasterPos2i(x, y);
	int32 length = (int32)strlen(buffer);
	for (int32 i = 0; i < length; ++i)
	{
		glutBitmapCharacter(GLUT_BITMAP_8_BY_13, buffer[i]);
	}

	glPopMatrix();
	glMatrixMode(GL_PROJECTION);
	glPopMatrix();
	glMatrixMode(GL_MODELVIEW);
    */
}

void DebugDraw::DrawAABB(b2AABB* aabb, const b2Color& color)
{
    sf::Shape rect = sf::Shape::Rectangle(
        aabb->lowerBound.x*PHYSICS_WORLD_RATIO,
        aabb->lowerBound.y*PHYSICS_WORLD_RATIO,
        aabb->upperBound.x*PHYSICS_WORLD_RATIO,
        aabb->upperBound.y*PHYSICS_WORLD_RATIO,
        sf::Color(color.r*255,color.g*255,color.b*255,128)
        );
    rect.EnableFill(false);
    rect.SetOutlineWidth(1);
    rect.EnableOutline(true);
    app->Draw(rect);
}
